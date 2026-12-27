import { useSyncExternalStore } from "react";
import { detenerSimulacionDeEntregas, estadoSimulacionDeEntregas, iniciarSimulacionDeEntregas } from "../../api/cliente";
import { escuchar } from "../../auth/eventos";
import { esTransitorio, ponerTarea, quitarTarea, textoDeError } from "../../tareas/bus";
import { parseServerDateTime } from "../../utils/fechas";

/**
 * Simulación de los pedidos que elige el cliente. El server entrega el recorrido completo de una vez: los activos se
 * planifican (un estimado) y los entregados repiten los vuelos que de verdad tomaron. El reloj (velocidad y pausa) vive
 * aquí, fuera de React: sigue corriendo al cambiar de pantalla y se ve en el panel. Como todo está en el navegador, termina
 * de verse aunque el server se apague o se reinicie.
 * El reloj salta los ratos en los que no vuela nada (pueden pasar semanas entre un pedido y otro).
 * Una a la vez. Al terminar queda un resumen con sus métricas y su reporte; el mapa vuelve a la operación real.
 */
export const MAX_SIMULAR = 10;
export const VELOCIDADES = [600, 1200, 2400, 4800];
const TAREA = "simulacion-entregas";
const CONSULTA_MS = 1500;
const ESPERA_SIN_SERVIDOR_MS = 5000;
const PAUSA_FINAL_MS = 2500;       // se alcanza a ver la última llegada antes de volver al mapa real
const MARGEN_MS = 20 * 60 * 1000;  // antes de cada despegue y después de cada aterrizaje: se ve la escala

const inicial = () => ({
  fase: null, pedidos: [], reales: [], aviso: null, solucion: null, planificadaMs: null, inicioMs: null, finMs: null,
  tramos: [], totalMs: 0, velocidad: 1200, pausada: false, baseMs: 0, baseRealMs: null, resumen: null,
});
let estado = inicial();
let turno = 0;        // una simulación detenida no debe revivir con una respuesta que llega tarde
let reloj = null;
const oyentes = new Set();

const set = (cambios) => { estado = { ...estado, ...cambios }; oyentes.forEach((fn) => fn()); };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Ratos con algún vuelo en el aire, uno tras otro: [{ inicio, fin, desde }] ('desde' = tiempo ya recorrido al empezar)
function lineaDeTiempo(vuelos) {
  const tramos = [];
  let total = 0;
  [...vuelos].sort((a, b) => a.inicio - b.inicio).forEach((v) => {
    const ultimo = tramos[tramos.length - 1];
    const inicio = v.inicio - MARGEN_MS, fin = v.fin + MARGEN_MS;
    if (ultimo && inicio <= ultimo.fin) ultimo.fin = Math.max(ultimo.fin, fin);
    else tramos.push({ inicio, fin });
  });
  tramos.forEach((t) => { t.desde = total; total += t.fin - t.inicio; });
  return { tramos, total };
}

const recorrido = () => Math.min(estado.totalMs, estado.pausada ? estado.baseMs : estado.baseMs + (Date.now() - estado.baseRealMs) * estado.velocidad);
// Hora simulada actual
export function ahoraDeEntrega() {
  if (!estado.tramos.length) return Date.now();
  const r = recorrido();
  const t = estado.tramos.findLast((x) => x.desde <= r) ?? estado.tramos[0];
  return Math.min(t.fin, t.inicio + (r - t.desde));
}
// 0..1
const avanceDeEntrega = () => (estado.totalMs > 0 ? recorrido() / estado.totalMs : 0);

function limpiar() {
  turno += 1;
  clearInterval(reloj);
  reloj = null;
  const { velocidad } = estado;
  estado = { ...inicial(), velocidad };
  oyentes.forEach((fn) => fn());
}
escuchar("logout", limpiar);

const olvidarEnServidor = () => { detenerSimulacionDeEntregas().catch(() => {}); };

function tarea(datos) {
  ponerTarea(TAREA, { titulo: "Simulando tus entregas", estado: "cargando", tipo: "simulacion-entrega", ver: "/cliente", reintentar: null, ...datos });
}

// "Cancelar" mientras se planifica
export function cancelarEntrega() {
  limpiar();
  quitarTarea(TAREA);
  olvidarEnServidor();
}

// Llegó al final o se pulsó "Terminar": el server la conserva hasta cerrar el resumen (su reporte sale de ahí)
export function terminarEntrega() {
  const { solucion, pedidos, reales, aviso } = estado;
  limpiar();
  set({ resumen: { solucion, pedidos, reales, aviso } });
  ponerTarea(TAREA, { titulo: "Simulación terminada", detalle: "La simulación finalizó correctamente.", estado: "ok", pct: null });
}

export function cerrarResumen() {
  set({ resumen: null });
  if (!estado.fase) olvidarEnServidor();
}

function fallar(detalle, titulo = "No se pudo simular la entrega") {
  const { pedidos } = estado;
  limpiar();
  ponerTarea(TAREA, { titulo, detalle, estado: "error", ver: null, pct: null, reintentar: () => { quitarTarea(TAREA); simularEntregas(pedidos); } });
}

function tic(mio) {
  if (mio !== turno) return;
  tarea({ pct: avanceDeEntrega() * 100, detalle: estado.pausada ? "La simulación está en pausa." : "Se está mostrando el recorrido de tus pedidos." });
  if (recorrido() >= estado.totalMs) {
    clearInterval(reloj);
    reloj = null;
    setTimeout(() => { if (mio === turno) terminarEntrega(); }, PAUSA_FINAL_MS);
  }
}

function arrancar(r, mio) {
  const vuelos = (r.solucion?.vuelosEnTransito ?? [])
    .map((v) => ({ inicio: parseServerDateTime(v.fechaHoraSalida), fin: parseServerDateTime(v.fechaHoraLlegada) }))
    .filter((v) => v.inicio != null && v.fin > v.inicio);
  if (!vuelos.length) { fallar("Los pedidos elegidos no tienen vuelos para mostrar."); olvidarEnServidor(); return; }
  const { tramos, total } = lineaDeTiempo(vuelos);
  set({
    fase: "corriendo", solucion: r.solucion, reales: r.reales ?? [], aviso: r.mensaje ?? null, planificadaMs: Date.now(),
    tramos, totalMs: total, inicioMs: tramos[0].inicio, finMs: tramos[tramos.length - 1].fin, baseMs: 0, baseRealMs: Date.now(), pausada: false,
  });
  reloj = setInterval(() => tic(mio), 1000);
  tic(mio);
}

export async function simularEntregas(pedidos) {
  if (estado.fase || !pedidos?.length) return;
  limpiar();
  const mio = turno;
  set({ fase: "planificando", pedidos });
  tarea({ pct: null, detalle: "Se están planificando las rutas de tus pedidos." });
  try {
    let r = await iniciarSimulacionDeEntregas(pedidos.map((p) => p.codigo));
    while (mio === turno && r.estado === "CARGANDO") {
      await esperar(CONSULTA_MS);
      if (mio !== turno) return;
      try {
        r = await estadoSimulacionDeEntregas();
      } catch (e) {
        // Sin respuesta no se cancela: se espera a que vuelva (se puede cancelar desde el mapa)
        if (!esTransitorio(e)) throw e;
        await esperar(ESPERA_SIN_SERVIDOR_MS);
      }
    }
    if (mio !== turno) return;
    if (r.estado === "LISTA") arrancar(r, mio);
    else if (r.existe === false) fallar("El servidor se reinició durante la planificación.", "Simulación cancelada");
    else fallar(r.mensaje || "Ocurrió un error al planificar las rutas.");
  } catch (e) {
    if (mio === turno) fallar(textoDeError(e));
  }
}

export function cambiarVelocidad(velocidad) {
  set({ baseMs: recorrido(), baseRealMs: Date.now(), velocidad });
}

export function alternarPausa() {
  set({ baseMs: recorrido(), baseRealMs: Date.now(), pausada: !estado.pausada });
}

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
export const useSimulacionEntrega = () => useSyncExternalStore(suscribirse, () => estado);