import { offsetHorasZona } from "../utils/zona";
import { http, post } from "./http";

// Espacio del cliente: todo sale de su sesión (el server nunca acepta otro código de cliente)
export async function listarAeropuertosCliente() {
  const { dtos } = await post("/cliente/aeropuertos");
  return dtos ?? [];
}

export const obtenerCondiciones = () => post("/cliente/condiciones");

// { solucion (solo sus pedidos), estado: CARGANDO | LISTA | SIN_DATOS | ERROR, version }
export async function obtenerMiOperacion() {
  const { data } = await http.post("/cliente/operacion");
  return { solucion: data?.solucion ?? null, estado: data?.estado ?? (data?.solucion ? "LISTA" : "SIN_DATOS"), version: data?.version ?? 0 };
}

// filtro: EN_CURSO | ENTREGADOS | NO_ENTREGADOS (cancelados o no atendidos)
export async function listarMisPedidos(pagina = 0, tamanio = 100, filtro = null) {
  const r = await post("/cliente/pedidos", { pagina, tamanio, filtro });
  const total = typeof r.total === "number" ? r.total : Number(r.mensaje) || (r.dtos ?? []).length;
  return { pedidos: r.dtos ?? [], total };
}

// Devuelve { codigo, mensaje }
export async function registrarMiPedido(codDestino, cantidadSolicitada) {
  const r = await post("/cliente/pedidos/registrar", { codDestino, cantidadSolicitada });
  return { codigo: r.token, mensaje: r.mensaje };
}

export const cancelarMiPedido = (codigo) => post("/cliente/pedidos/cancelar", { codigo });

// Simulación de los pedidos elegidos: { existe, id, estado: CARGANDO | LISTA | ERROR, mensaje, reales (códigos ya entregados), solucion }
export const iniciarSimulacionDeEntregas = (codigos) => post("/cliente/simulacion/iniciar", { codigos });
export const estadoSimulacionDeEntregas = () => post("/cliente/simulacion/estado");
export const detenerSimulacionDeEntregas = () => post("/cliente/simulacion/detener");

// Reporte: { origen: PEDIDOS | SIMULACION, formato: pdf | txt, codigos }. Las horas salen en la zona de la sesión.
export async function pedirReporte({ origen, formato = "pdf", codigos = null }) {
  const { data } = await http.post("/cliente/reporte", { origen, formato, codigos, husoHorario: offsetHorasZona() }, { responseType: "blob" });
  return data;
}
// Al correo de la propia cuenta
export const enviarReporte = ({ origen, formato = "pdf", codigos = null }) =>
  post("/cliente/reporte/enviar", { origen, formato, codigos, husoHorario: offsetHorasZona() });