import { useSyncExternalStore } from "react";
import { listarAeropuertosCliente, listarMisPedidos, obtenerCondiciones, obtenerMiOperacion } from "../../api/cliente";
import { aplicarAlertas } from "../../scenario/alertas";
import { escuchar } from "../../auth/eventos";
import { ponerTarea } from "../../tareas/bus";
import { invalidarPaginado } from "../../paginacion/usePaginado";

/**
 * Datos del espacio del cliente, compartidos entre pantallas y fuera de React: aeropuertos, su parte de la operación
 * y sus pedidos. Así ir y volver rápido entre "Mis envíos" y "Nuevo pedido" no repite peticiones.
 *  - La operación y los pedidos en curso se piden una vez al iniciar sesión (o al recargar la página). Después solo
 *    cambian con el botón de recargar (⟳), que queda bloqueado hasta que todo vuelve. No se actualizan solos.
 *  - Solo esas cargas reales levantan la tarea "Cargando tus envíos" en el panel (navegar entre pantallas no).
 *  - Cada petición se comparte (single-flight): si ya hay una en curso, quien llama recibe esa misma.
 */
const REINTENTO_CARGA_MS = 4000;       // mientras el server reconstruye la operación
const PEDIDOS_FRESCOS_MS = 10000;      // al volver a la pantalla, la lista se reutiliza si es reciente

const inicial = () => ({
  cuenta: null,             // usuario + demo: otra demo son otros pedidos aunque el usuario sea el mismo
  aeropuertos: null,
  condiciones: null,        // plazos, límites y precio vigentes (Parámetros)
  operacion: null,          // { solucion, estado, version, recibidaEn }
  pedidos: null,            // pedidos en curso (los entregados se paginan aparte)
  errorPedidos: null,       // por qué no llegó la lista (null = sin error)
  actualizando: false,      // petición de operación en curso
  recargando: false,        // carga visible (login, F5 o ⟳) en curso: el botón queda bloqueado
});
export const RECURSO_ENTREGADOS = "cliente-entregados";
const TAREA = "envios";

let estado = inicial();
const oyentes = new Set();
const enCurso = { aeropuertos: null, condiciones: null, operacion: null, pedidos: null };
let pedidosEn = 0;
let reintento = null;
let cargaVisible = false;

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
  cargaVisible = false;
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
  if (r.estado === "CARGANDO") reintento = setTimeout(() => cargarOperacion({ forzar: true }).catch(() => {}), REINTENTO_CARGA_MS);
  terminarCargaVisible();
}

// La tarea del panel termina cuando la operación ya no está "CARGANDO" y los pedidos llegaron
const RESULTADO = {
  LISTA: { titulo: "Cargando tus envíos", detalle: "Tus pedidos ya están en el mapa.", estado: "ok" },
  SIN_DATOS: { titulo: "Cargando tus envíos", detalle: "Aún no hay vuelos planificados: tus pedidos aparecerán en el mapa cuando se planifiquen.", estado: "ok" },
  ERROR: { titulo: "No se pudieron cargar tus envíos", detalle: "Intenta de nuevo en unos minutos.", estado: "error" },
};
function empezarCargaVisible() {
  cargaVisible = true;
  set({ recargando: true });
  ponerTarea(TAREA, { titulo: "Cargando tus envíos", detalle: "Preparando el mapa y la lista de tus pedidos.", estado: "cargando" });
}
function terminarCargaVisible(error = null) {
  if (!cargaVisible) return;
  if (error) {
    cargaVisible = false;
    set({ recargando: false });
    ponerTarea(TAREA, { ...RESULTADO.ERROR, detalle: error.message || RESULTADO.ERROR.detalle });
    return;
  }
  const op = estado.operacion;
  if (!op || op.estado === "CARGANDO" || estado.pedidos === null || enCurso.pedidos) return;
  cargaVisible = false;
  set({ recargando: false });
  ponerTarea(TAREA, RESULTADO[op.estado] ?? RESULTADO.LISTA);
}

export function cargarAeropuertos() {
  if (estado.aeropuertos) return Promise.resolve(estado.aeropuertos);
  return unaVez("aeropuertos", async () => {
    const lista = await listarAeropuertosCliente();
    set({ aeropuertos: lista });
    return lista;
  });
}

export function cargarCondiciones() {
  return unaVez("condiciones", async () => {
    const condiciones = await obtenerCondiciones();
    aplicarAlertas(condiciones);
    set({ condiciones });
    return condiciones;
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

// Botón de recargar (⟳): operación + pedidos en curso + entregados. Bloqueado mientras recarga (devuelve null)
export function recargarTodo() {
  if (estado.recargando) return null;
  empezarCargaVisible();
  invalidarPaginado(RECURSO_ENTREGADOS);
  return cargarTodo();
}

function cargarTodo() {
  return Promise.all([cargarOperacion({ forzar: true }), cargarPedidos({ forzar: true })])
    .then(() => terminarCargaVisible())
    .catch((e) => { terminarCargaVisible(e); throw e; });
}

export function cargarPedidos({ forzar = false } = {}) {
  if (!forzar && estado.pedidos && Date.now() - pedidosEn < PEDIDOS_FRESCOS_MS) return Promise.resolve(estado.pedidos);
  return unaVez("pedidos", async () => {
    set({ errorPedidos: null });
    try {
      const { pedidos } = await listarMisPedidos(0, 50, "EN_CURSO");
      pedidosEn = Date.now();
      set({ pedidos });
      return pedidos;
    } catch (e) {
      set({ errorPedidos: e.message || "Intenta de nuevo en unos minutos." });
      throw e;
    }
  });
}

// Al iniciar sesión (o recargar) como cliente: todo se pide una vez
export function iniciarDatosCliente(codUsuario, codigoDemo) {
  const cuenta = codUsuario ? `${codUsuario}@${codigoDemo ?? ""}` : null;
  if (!cuenta || estado.cuenta === cuenta) return;
  reiniciar();
  set({ cuenta });
  cargarAeropuertos().catch(() => {});
  cargarCondiciones().catch(() => {});
  empezarCargaVisible();
  cargarTodo().catch(() => {});
}

// Tras registrar o cancelar un pedido: solo la lista en curso (sin tarea de carga)
export function refrescarPedidosEnCurso() {
  return cargarPedidos({ forzar: true });
}

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const leer = () => estado;

export const useDatosCliente = () => useSyncExternalStore(suscribirse, leer);
