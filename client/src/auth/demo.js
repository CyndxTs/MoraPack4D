import { leerSesion } from "./session";

/**
 * Cuentas demo: cada navegador tiene un código y sus tres roles comparten los pedidos y eventos guardados con él.
 * El server es quien aísla los datos; aquí el código se recuerda para retomar la misma demo al volver a entrar.
 */
const CLAVE = "morapack.demo";

export function leerCodigoDemo() {
  try { return localStorage.getItem(CLAVE); } catch { return null; }
}

export function guardarCodigoDemo(codigo) {
  if (!codigo) return;
  try { localStorage.setItem(CLAVE, codigo); } catch { /* sin almacenamiento: se abre una demo nueva cada vez */ }
}

// Código de la demo de la sesión abierta (null = cuenta normal)
export const codigoDemoDeSesion = () => leerSesion()?.codigoDemo ?? null;

// El administrador demo solo mira; al trabajador demo los planes tampoco se le dejan modificar
export const esSoloLectura = (usuario) => !!usuario?.esDemo && usuario.tipoUsuario === "ADMINISTRADOR";
