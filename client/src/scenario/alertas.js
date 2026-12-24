import { useSyncExternalStore } from "react";
import { escuchar } from "../auth/eventos";

/**
 * Niveles de ocupación que fija el administrador (Parámetros): verde hasta el primer valor, rojo desde el segundo.
 * Los usan el mapa, la leyenda, los paneles y el Dashboard. En porcentaje.
 */
const INICIAL = { almacen: [50, 80], vuelo: [50, 90], horasLimite: 1 };
let alertas = INICIAL;
const oyentes = new Set();

const par = (a, b, base) => (Number.isFinite(a) && Number.isFinite(b) && a < b ? [a, b] : base);

// 'p': ParametrosDTO o las condiciones del cliente
export function aplicarAlertas(p) {
  if (!p) return;
  const nuevo = {
    almacen: par(p.alertaAlmacenAmarillo, p.alertaAlmacenRojo, alertas.almacen),
    vuelo: par(p.alertaVueloAmarillo, p.alertaVueloRojo, alertas.vuelo),
    horasLimite: p.horasLimiteCancelacion ?? alertas.horasLimite, // para cancelar antes del primer vuelo
  };
  if (JSON.stringify(nuevo) === JSON.stringify(alertas)) return;
  alertas = nuevo;
  oyentes.forEach((fn) => fn());
}
escuchar("logout", () => { alertas = INICIAL; oyentes.forEach((fn) => fn()); });

// 'tipo': almacen | vuelo. Devuelve verde | amarillo | rojo
export function nivelDe(tipo, pct) {
  const [amarillo, rojo] = alertas[tipo];
  if (pct == null || !Number.isFinite(pct) || pct < amarillo) return "verde";
  return pct < rojo ? "amarillo" : "rojo";
}

export const COLOR_NIVEL = { verde: "#39D98A", amarillo: "#FFC24D", rojo: "#FF6B7A" };

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
export const useAlertas = () => useSyncExternalStore(suscribirse, () => alertas);
