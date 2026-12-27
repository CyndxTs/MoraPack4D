import { useSyncExternalStore } from "react";
import { consultarSalud } from "../api/salud";
import { INTENTOS_MAX, ponerTarea, quitarTarea } from "../tareas/bus";

/**
 * Estado del servidor para toda la web: si no responde, los botones que lo necesitan se bloquean (servidor/Servidor.jsx).
 *  - Se comprueba al cargar la página, cada 5 min con sesión y pestaña visible, y con "Reintentar". Siempre se ve en el
 *    panel de tareas.
 *  - 3 intentos de 5 s. Mientras se comprueba algo que venía bien no se bloquea nada: solo si fallan los 3.
 *  - Con el parámetro "Verificar salud del servidor" apagado no se llama al server ni se bloquea nada. Este navegador
 *    recuerda su valor; lo actualizan el propio health, el inicio de sesión y cada renovación del token.
 */
const STORAGE = "morapack.verificarSalud";
const TAREA = "salud";
const INTENTO_MS = 5000;
export const CADA_MS = 5 * 60 * 1000;

// fase: "inicial" (primera comprobación) | "listo" | "caido" | "libre" (verificación apagada)
let estado = { fase: "inicial", comprobando: false };
let enCurso = null;
let turno = 0;     // al apagar el parámetro, una comprobación que estaba en curso ya no cuenta
let ultimaMs = 0;  // cuándo terminó la última (o cuándo tocaba, si está apagada)
const oyentes = new Set();

const set = (cambios) => { estado = { ...estado, ...cambios }; oyentes.forEach((fn) => fn()); };
const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function verificacionActiva() {
  try { return localStorage.getItem(STORAGE) !== "0"; } catch { return true; }
}

// Valor del parámetro que mandó el server (undefined = la respuesta no lo traía)
export function recordarVerificacion(activa) {
  if (typeof activa !== "boolean") return;
  try { localStorage.setItem(STORAGE, activa ? "1" : "0"); } catch { /* modo privado */ }
  if (!activa) {
    turno += 1;
    enCurso = null;
    if (estado.fase !== "libre") { quitarTarea(TAREA); set({ fase: "libre", comprobando: false }); }
  } else if (estado.fase === "libre") set({ fase: "listo" }); // el valor acaba de llegar del server: está encendido
}

async function ejecutar(mio) {
  for (let intento = 1; intento <= INTENTOS_MAX; intento += 1) {
    ponerTarea(TAREA, {
      titulo: "Comprobando conexión con el servidor", detalle: "Se está comprobando si el servidor está disponible.",
      estado: "cargando", intento, orden: 0, discreta: estado.fase === "listo", reintentar: null,
    });
    const inicio = Date.now();
    const r = await consultarSalud(INTENTO_MS);
    if (mio !== turno) return;
    if (r.verificarSalud === false) { ultimaMs = Date.now(); recordarVerificacion(false); return; }
    recordarVerificacion(r.verificarSalud);
    if (r.ok) {
      ultimaMs = Date.now();
      set({ fase: "listo", comprobando: false });
      ponerTarea(TAREA, { titulo: "Conexión con el servidor establecida", detalle: "El servidor está encendido y disponible.", estado: "ok", intento: null });
      return;
    }
    // Un fallo inmediato (sin red, reiniciándose) también ocupa sus 5 s: si no, los 3 intentos se gastan al instante
    if (intento < INTENTOS_MAX) await esperar(Math.max(0, INTENTO_MS - (Date.now() - inicio)));
    if (mio !== turno) return;
  }
  ultimaMs = Date.now();
  set({ fase: "caido", comprobando: false });
  ponerTarea(TAREA, {
    titulo: "Servidor no disponible", detalle: "El servidor está desactivado o todavía se está encendiendo.",
    estado: "error", intento: null, discreta: false, reintentar: () => { comprobarServidor(); },
  });
}

// Lanza una comprobación (si ya hay una en curso, se une a ella)
export function comprobarServidor() {
  if (enCurso) return enCurso;
  if (!verificacionActiva()) {
    ultimaMs = Date.now();
    if (estado.fase !== "libre") set({ fase: "libre", comprobando: false });
    return Promise.resolve();
  }
  const mio = ++turno;
  set({ comprobando: true, ...(estado.fase === "libre" ? { fase: "listo" } : {}) });
  const p = ejecutar(mio).finally(() => { if (enCurso === p) enCurso = null; });
  enCurso = p;
  return p;
}

/**
 * Comprobación cada 5 min (con sesión). Con la pestaña oculta no se llama al server: si en ese tiempo tocaba alguna,
 * al volver se hace UNA sola y la cuenta de 5 min empieza de nuevo. Devuelve la función para detenerla.
 */
export function programarComprobaciones() {
  let vivo = true;
  let timer = null;
  const programar = () => {
    clearTimeout(timer);
    if (!vivo || document.visibilityState === "hidden") return;
    timer = setTimeout(tocar, Math.max(0, ultimaMs + CADA_MS - Date.now()));
  };
  const tocar = () => {
    // "Reintentar" pudo hacer una hace menos: se cuenta desde ella
    if (Date.now() < ultimaMs + CADA_MS - 50) { programar(); return; }
    comprobarServidor().finally(programar);
  };
  document.addEventListener("visibilitychange", programar);
  // La primera la hace la carga de la página: si sigue en curso, se cuenta desde que termine
  if (enCurso) enCurso.finally(programar); else programar();
  return () => { vivo = false; clearTimeout(timer); document.removeEventListener("visibilitychange", programar); };
}

const bloquea = () => estado.fase === "inicial" || estado.fase === "caido";
export const servidorBloqueado = bloquea;
export const useServidorBloqueado = () => useSyncExternalStore(suscribirse, bloquea);
export const useServidor = () => useSyncExternalStore(suscribirse, () => estado);
