import { useSyncExternalStore } from "react";
import { detenerSimulacionDeEntregas, estadoSimulacionDeEntregas, iniciarSimulacionDeEntregas, sigueSimulacionDeEntregas } from "../../api/cliente";
import { escuchar } from "../../auth/eventos";
import { ponerTarea, quitarTarea } from "../../tareas/bus";
import { parseServerDateTime } from "../../utils/fechas";

/**
 * "Simular entrega" del cliente. El server planifica una sola vez y entrega el recorrido completo; el reloj (velocidad y
 * pausa) vive aquí, fuera de React: sigue corriendo al cambiar de pantalla y se ve en el panel de tareas.
 * Una a la vez. Al terminar o detenerla, el mapa vuelve a la operación real.
 */
export const VELOCIDADES = [600, 1200, 2400, 4800];
const TAREA = "simulacion-entregas";
const CONSULTA_MS = 1500;
const REVISION_MS = 15000;   // ¿el server se reinició mientras se veía?
const REINICIADA = { titulo: "Simulación cancelada", mensaje: "El servidor se reinició. Puedes volver a simular tus entregas." };
const PAUSA_FINAL_MS = 2500; // se alcanza a ver la última llegada antes de volver al mapa real

const inicial = () => ({ fase: null, solucion: null, planificadaMs: null, inicioMs: null, finMs: null, velocidad: 1200, pausada: false, baseSimMs: null, baseRealMs: null });
let estado = inicial();
let turno = 0;        // una simulación detenida no debe revivir con una respuesta que llega tarde
let reloj = null;
let revision = null;
const oyentes = new Set();

const set = (cambios) => { estado = { ...estado, ...cambios }; oyentes.forEach((fn) => fn()); };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Hora simulada actual
export function ahoraDeEntrega() {
  const { inicioMs, finMs, baseSimMs, baseRealMs, velocidad, pausada } = estado;
  if (inicioMs == null) return Date.now();
  return Math.min(finMs, pausada ? baseSimMs : baseSimMs + (Date.now() - baseRealMs) * velocidad);
}
const avance = () => (estado.finMs > estado.inicioMs ? ((ahoraDeEntrega() - estado.inicioMs) / (estado.finMs - estado.inicioMs)) * 100 : 0);

function limpiar() {
  turno += 1;
  clearInterval(reloj);
  reloj = null;
  clearInterval(revision);
  const { velocidad } = estado;
  estado = { ...inicial(), velocidad };
  oyentes.forEach((fn) => fn());
}
escuchar("logout", limpiar);

function tarea(datos) {
  ponerTarea(TAREA, { titulo: "Simulando tus entregas", tipo: "simulacion-entrega", ver: "/cliente", cancelar: detenerEntrega, textoCancelar: "Detener la simulación", ...datos });
}

export function detenerEntrega() {
  limpiar();
  quitarTarea(TAREA);
  detenerSimulacionDeEntregas().catch(() => {});
}

function terminar() {
  limpiar();
  ponerTarea(TAREA, { titulo: "Simulación de entregas terminada", detalle: "El mapa volvió a mostrar tus envíos reales.", estado: "ok", cancelar: null, ver: null, pct: null });
  detenerSimulacionDeEntregas().catch(() => {});
}

function fallar(mensaje, titulo = "No se pudo simular") {
  limpiar();
  ponerTarea(TAREA, { titulo, detalle: mensaje, estado: "error", cancelar: () => quitarTarea(TAREA), textoCancelar: null, reintentar: null, ver: null, pct: null });
}

function tic(mio) {
  if (mio !== turno) return;
  tarea({ estado: "cargando", pct: avance(), detalle: estado.pausada ? "En pausa." : `A x${estado.velocidad} del tiempo real.` });
  if (ahoraDeEntrega() >= estado.finMs) {
    clearInterval(reloj);
    reloj = null;
    setTimeout(() => { if (mio === turno) terminar(); }, PAUSA_FINAL_MS);
  }
}

function arrancar(r, mio) {
  const inicioMs = parseServerDateTime(r.inicio) ?? Date.now();
  const llegadas = (r.solucion?.vuelosEnTransito ?? []).map((v) => parseServerDateTime(v.fechaHoraLlegada)).filter((t) => t != null && t > inicioMs);
  if (!llegadas.length) { fallar("No hay vuelos de tus pedidos para mostrar."); detenerSimulacionDeEntregas().catch(() => {}); return; }
  set({ fase: "corriendo", solucion: r.solucion, planificadaMs: Date.now(), inicioMs, finMs: Math.max(...llegadas), baseSimMs: inicioMs, baseRealMs: Date.now(), pausada: false });
  reloj = setInterval(() => tic(mio), 1000);
  revision = setInterval(() => {
    sigueSimulacionDeEntregas().then((sigue) => { if (!sigue && mio === turno) fallar(REINICIADA.mensaje, REINICIADA.titulo); }).catch(() => {});
  }, REVISION_MS);
  tic(mio);
}

export async function simularEntregas() {
  if (estado.fase) return;
  limpiar();
  const mio = turno;
  set({ fase: "planificando" });
  tarea({ estado: "cargando", pct: null, detalle: "Buscando la mejor ruta para tus pedidos.", reintentar: null });
  try {
    let r = await iniciarSimulacionDeEntregas();
    while (mio === turno && r.estado === "CARGANDO") {
      await esperar(CONSULTA_MS);
      r = await estadoSimulacionDeEntregas();
    }
    if (mio !== turno) return;
    if (r.estado === "LISTA") arrancar(r, mio);
    else if (r.existe === false) fallar(REINICIADA.mensaje, REINICIADA.titulo);
    else fallar(r.mensaje || "La simulación se perdió. Intenta de nuevo.");
  } catch (e) {
    if (mio === turno) fallar(e.message);
  }
}

export function cambiarVelocidad(velocidad) {
  set({ baseSimMs: ahoraDeEntrega(), baseRealMs: Date.now(), velocidad });
}

export function alternarPausa() {
  set({ baseSimMs: ahoraDeEntrega(), baseRealMs: Date.now(), pausada: !estado.pausada });
}

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
export const useSimulacionEntrega = () => useSyncExternalStore(suscribirse, () => estado);
