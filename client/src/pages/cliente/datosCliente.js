import { useSyncExternalStore } from "react";
import { listarAeropuertosCliente, listarMisPedidos, obtenerMiOperacion } from "../../api/cliente";
import { escuchar } from "../../auth/eventos";

/**
 * Datos del espacio del cliente, compartidos entre pantallas y fuera de React: aeropuertos, su parte de la operación
 * y sus pedidos. Así ir y volver rápido entre "Mis envíos" y "Nuevo pedido" no repite peticiones.
 *  - La operación y los pedidos se piden una vez al iniciar sesión (o al recargar la página). Después solo cambian
 *    con el botón de recargar (⟳): una sola petición a la vez y una espera mínima entre clics, así 100 clics
 *    seguidos son una sola petición. No se actualizan solos (ni por WebSocket ni cada cierto tiempo).
 *  - Cada petición se comparte (single-flight): si ya hay una en curso, quien llama recibe esa misma.
 */
const ESPERA_ACTUALIZAR_MS = 5000;     // entre dos "Actualizar operación"
const REINTENTO_CARGA_MS = 4000;       // mientras el server reconstruye la operación
const PEDIDOS_FRESCOS_MS = 10000;      // al volver a la pantalla, la lista se reutiliza si es reciente

const inicial = () => ({
  codUsuario: null,
  aeropuertos: null,
  operacion: null,          // { solucion, estado, version, recibidaEn }
  pedidos: null,
  actualizando: false,      // petición de operación en curso
  esperaHasta: 0,           // hasta cuándo el botón "Actualizar" está en espera
});

let estado = inicial();
const oyentes = new Set();
const enCurso = { aeropuertos: null, operacion: null, pedidos: null };
let pedidosEn = 0;
let reintento = null;
let finEspera = null;

function set(cambios) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((fn) => fn());
}

function unaVez(clave, fn) {
  if (!enCurso[clave]) enCurso[clave] = fn().finally(() => { enCurso[clave] = null; });
  return enCurso[clave];
}

function reiniciar() {
  clearTimeout(reintento);
  clearTimeout(finEspera);
  pedidosEn = 0;
  estado = inicial();
  oyentes.forEach((fn) => fn());
}

escuchar("logout", reiniciar);

// La solución solo se reemplaza por una igual o más nueva (una respuesta que llega tarde no pisa a otra)
function aplicar(r) {
  const actual = estado.operacion;
  if (r.solucion && actual?.solucion && (r.version ?? 0) < (actual.version ?? 0)) return;
  set({ operacion: { ...r, recibidaEn: Date.now() } });
  clearTimeout(reintento);
  if (r.estado === "CARGANDO") reintento = setTimeout(() => cargarOperacion({ forzar: true }), REINTENTO_CARGA_MS);
}

export function cargarAeropuertos() {
  if (estado.aeropuertos) return Promise.resolve(estado.aeropuertos);
  return unaVez("aeropuertos", async () => {
    const lista = await listarAeropuertosCliente();
    set({ aeropuertos: lista });
    return lista;
  });
}

export function cargarOperacion({ forzar = false } = {}) {
  if (!forzar && estado.operacion) return Promise.resolve(estado.operacion);
  return unaVez("operacion", async () => {
    set({ actualizando: true });
    try {
      const r = await obtenerMiOperacion();
      aplicar(r);
      return r;
    } catch (e) {
      if (!estado.operacion?.solucion) set({ operacion: { solucion: null, estado: "ERROR", version: 0, recibidaEn: Date.now() } });
      throw e;
    } finally {
      set({ actualizando: false });
    }
  });
}

// Botón de recargar (⟳): operación + pedidos. Ignora los clics mientras hay una petición o durante la espera (devuelve null)
export function recargarTodo() {
  if (estado.actualizando || Date.now() < estado.esperaHasta) return null;
  const esperaHasta = Date.now() + ESPERA_ACTUALIZAR_MS;
  set({ esperaHasta });
  clearTimeout(finEspera);
  finEspera = setTimeout(() => set({ esperaHasta: 0 }), ESPERA_ACTUALIZAR_MS);
  return Promise.all([cargarOperacion({ forzar: true }), cargarPedidos({ forzar: true })]);
}

export function cargarPedidos({ forzar = false } = {}) {
  if (!forzar && estado.pedidos && Date.now() - pedidosEn < PEDIDOS_FRESCOS_MS) return Promise.resolve(estado.pedidos);
  return unaVez("pedidos", async () => {
    const { pedidos } = await listarMisPedidos();
    pedidosEn = Date.now();
    set({ pedidos });
    return pedidos;
  });
}

// Al iniciar sesión (o recargar) como cliente: todo se pide una vez
export function iniciarDatosCliente(codUsuario) {
  if (!codUsuario || estado.codUsuario === codUsuario) return;
  reiniciar();
  set({ codUsuario });
  cargarAeropuertos().catch(() => {});
  cargarOperacion({ forzar: true }).catch(() => {});
  cargarPedidos({ forzar: true }).catch(() => {});
}

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const leer = () => estado;

export const useDatosCliente = () => useSyncExternalStore(suscribirse, leer);
