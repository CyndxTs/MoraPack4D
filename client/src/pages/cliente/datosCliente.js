import { useSyncExternalStore } from "react";
import { listarAeropuertosCliente, listarMisPedidos, obtenerCondiciones, obtenerMiOperacion } from "../../api/cliente";
import { aplicarAlertas } from "../../scenario/alertas";
import { escuchar } from "../../auth/eventos";
import { ponerTarea } from "../../tareas/bus";
import { parseServerDateTime } from "../../utils/fechas";
import { metricasDe } from "./calculoMetricas";
import { esEntregaDirecta } from "./estadoPedido";

/**
 * Datos del espacio del cliente, compartidos entre pantallas y fuera de React: aeropuertos, su parte de la operación
 * y sus pedidos. Así ir y volver rápido entre "Mis pedidos" y "Nuevo pedido" no repite peticiones.
 *  - La operación y los pedidos se piden una vez al iniciar sesión (o al recargar la página). Después solo cambian con
 *    el botón de recargar (⟳), que queda bloqueado hasta que todo vuelve, o cuando el cliente registra o cancela uno.
 *  - Los pedidos llegan en una sola consulta; aquí se reparten en las tres listas y de ellos salen las métricas. Las
 *    páginas de cada lista y los modales de elegir pedidos usan esto mismo, sin volver a pedir nada.
 *  - Solo esas cargas reales levantan la tarea "Cargando tus envíos" en el panel (navegar entre pantallas no).
 *  - Cada petición se comparte (single-flight): si ya hay una en curso, quien llama recibe esa misma.
 */
const REINTENTO_CARGA_MS = 4000;       // mientras el server reconstruye la operación
const POR_PETICION = 200;              // lo máximo que el server devuelve de una vez

const inicial = () => ({
  cuenta: null,             // usuario + demo: otra demo son otros pedidos aunque el usuario sea el mismo
  aeropuertos: null,
  condiciones: null,        // plazos, límites y precio vigentes (Parámetros)
  operacion: null,          // { solucion, estado, version, recibidaEn }
  listas: null,             // { curso, entregados, noEntregados }
  resumen: null,            // métricas de todos sus pedidos
  errorPedidos: null,       // por qué no llegó la lista (null = sin error)
  actualizando: false,      // petición de operación en curso
  recargando: false,        // carga visible (login, F5 o ⟳) en curso: el botón queda bloqueado
});
const TAREA = "envios";

let estado = inicial();
const oyentes = new Set();
const enCurso = { aeropuertos: null, condiciones: null, operacion: null, pedidos: null };
let reintento = null;
let cargaVisible = false;

function set(cambios) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((fn) => fn());
}

function unaVez(clave, fn) {
  if (!enCurso[clave]) {
    const p = fn().finally(() => { if (enCurso[clave] === p) enCurso[clave] = null; });
    enCurso[clave] = p;
  }
  return enCurso[clave];
}

function reiniciar() {
  Object.keys(enCurso).forEach((k) => { enCurso[k] = null; });
  clearTimeout(reintento);
  cargaVisible = false;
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
  LISTA: { titulo: "Envíos cargados", detalle: "Tus pedidos ya están en el mapa.", estado: "ok" },
  SIN_DATOS: { titulo: "Envíos cargados", detalle: "Aún no hay vuelos planificados para tus pedidos.", estado: "ok" },
  ERROR: { titulo: "No se pudieron cargar tus envíos", detalle: "No se pudo conectar con el servidor.", estado: "error", reintentar: () => { recargarTodo()?.catch(() => {}); } },
};
function empezarCargaVisible() {
  cargaVisible = true;
  set({ recargando: true });
  ponerTarea(TAREA, { titulo: "Cargando tus envíos", detalle: "Preparando el mapa y la lista de tus pedidos.", estado: "cargando", reintentar: null });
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
  if (!op || op.estado === "CARGANDO" || estado.listas === null || enCurso.pedidos) return;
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

// Botón de recargar (⟳): operación, listas y métricas. Bloqueado mientras recarga (devuelve null)
export function recargarTodo() {
  if (estado.recargando) return null;
  empezarCargaVisible();
  return cargarTodo();
}

function cargarTodo() {
  return Promise.all([cargarOperacion({ forzar: true }), cargarPedidos()])
    .then(() => terminarCargaVisible())
    .catch((e) => { terminarCargaVisible(e); throw e; });
}

// Entregado: no quedó nada en vuelo ni por planificar. No entregado: cancelado o no atendido
function listaDe(p, ahora) {
  if (p.estado && p.estado !== "ACTIVO") return "noEntregados";
  if (!p.fueAtendido) return "curso";
  return parseServerDateTime(p.fechaHoraUltimaLlegada) > ahora ? "curso" : "entregados";
}

function repartir(pedidos) {
  const ahora = Date.now();
  const listas = { curso: [], entregados: [], noEntregados: [] };
  pedidos.forEach((p) => listas[listaDe(p, ahora)].push(p));
  const entregados = new Set(listas.entregados);
  const resumen = metricasDe(pedidos.map((p) => ({
    cantidad: p.cantidadSolicitada, registroMs: parseServerDateTime(p.fechaHoraGeneracion), plazoMs: parseServerDateTime(p.fechaHoraExpiracion),
    entregaMs: entregados.has(p) ? parseServerDateTime(esEntregaDirecta(p) ? p.fechaHoraGeneracion : p.fechaHoraUltimaLlegada) : null,
  })));
  return { listas, resumen };
}

// Todos sus pedidos, sin filtrar por estado. Con más de 200 hacen falta varias páginas
async function traerPedidos() {
  const todos = new Map(); // por código: uno registrado entre dos páginas no debe repetir a otro
  for (let pagina = 0; ; pagina += 1) {
    const { pedidos, total } = await listarMisPedidos(pagina, POR_PETICION);
    pedidos.forEach((p) => todos.set(p.codigo, p));
    if (!pedidos.length || (pagina + 1) * POR_PETICION >= total) return [...todos.values()];
  }
}

function cargarPedidos() {
  return unaVez("pedidos", async () => {
    set({ errorPedidos: null });
    try {
      set(repartir(await traerPedidos()));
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

// Tras registrar o cancelar un pedido (sin tarea de carga)
export function refrescarPedidosEnCurso() {
  return cargarPedidos();
}

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const leer = () => estado;

export const useDatosCliente = () => useSyncExternalStore(suscribirse, leer);