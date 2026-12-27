import { listar, filtrar, get, post, listarPagina, filtrarPagina } from "./http";
import { TAMANIO_CATALOGO } from "../config";
import { cargarCatalogo, invalidarCatalogo, useCatalogo } from "../paginacion/useCatalogo";

// ---------- Aeropuertos ----------
export const listarAeropuertos = (pagina, tamanio) => listar("aeropuertos", pagina, tamanio);
export const listarTodosLosAeropuertos = () => listar("aeropuertos", 0, TAMANIO_CATALOGO);
export const filtrarAeropuertos = (modelo, pagina, tamanio) => filtrar("aeropuertos", modelo, pagina, tamanio);

// ---------- Planes de vuelo ----------
export const listarPlanes = (pagina, tamanio) => listar("planes", pagina, tamanio);
export const listarTodosLosPlanes = () => listar("planes", 0, TAMANIO_CATALOGO);

// ---------- Eventos ----------
export const listarEventos = (pagina, tamanio) => listar("eventos", pagina, tamanio);

// ---------- Países ----------
export const listarPaises = () => listar("paises", 0, TAMANIO_CATALOGO);
export const filtrarPaises = (modelo, pagina, tamanio) => filtrar("paises", modelo, pagina, tamanio);

// ---------- Usuarios ----------
export const listarClientes = (pagina, tamanio) => listar("clientes", pagina, tamanio);
export const filtrarClientes = (modelo, pagina, tamanio) => filtrar("clientes", modelo, pagina, tamanio);

// ---------- Catálogos compartidos en memoria (se piden una vez por sesión; ver useCatalogo) ----------
export const CATALOGO_AEROPUERTOS = "aeropuertos";
export const CATALOGO_PAISES = "paises";
export const obtenerAeropuertos = (forzar = false) => cargarCatalogo(CATALOGO_AEROPUERTOS, listarTodosLosAeropuertos, { forzar });
export const obtenerPaises = (forzar = false) => cargarCatalogo(CATALOGO_PAISES, listarPaises, { forzar });
export const useAeropuertos = () => useCatalogo(CATALOGO_AEROPUERTOS, listarTodosLosAeropuertos, { tituloError: "No se pudieron cargar los aeropuertos" });
export const usePaises = () => useCatalogo(CATALOGO_PAISES, listarPaises, { tituloError: "No se pudieron cargar los países" });
export { invalidarCatalogo };

// Usuarios (solo administrador): modelo.tipoUsuario filtra por rol
export const listarUsuarios = (pagina, tamanio) => listar("usuarios", pagina, tamanio);
export const filtrarUsuarios = (modelo, pagina, tamanio) => filtrar("usuarios", modelo, pagina, tamanio);
export const crearUsuario = (datos) => post("/usuarios/crear", datos);
export const cambiarRolUsuario = (codigo, rol) => post("/usuarios/cambiar-rol", { codigo, rol });
export const cambiarEstadoUsuario = (codigo, estado) => post("/usuarios/cambiar-estado", { codigo, estado });

// ---------- Datos de la operación guardados en BD ----------
export const listarRutas = (pagina, tamanio) => listar("rutas", pagina, tamanio);
export const listarVuelos = (pagina, tamanio) => listar("vuelos", pagina, tamanio);
export const listarRegistros = (pagina, tamanio) => listar("registros", pagina, tamanio);
export const listarLotes = (pagina, tamanio) => listar("lotes", pagina, tamanio);
export const listarSegmentaciones = (pagina, tamanio) => listar("segmentaciones", pagina, tamanio);

// ---------- Parámetros (fila única) ----------
// Jackson puede serializar dMin/iMax/kMin/kMax/nMax/tMax también como dmin/imax/... -> se normaliza aquí
export async function obtenerParametros() {
  const { dtos } = await get("/parametros");
  const p = dtos?.[0];
  if (!p) return null;
  return {
    ...p,
    dMin: p.dMin ?? p.dmin,
    iMax: p.iMax ?? p.imax,
    kMin: p.kMin ?? p.kmin,
    kMax: p.kMax ?? p.kmax,
    nMax: p.nMax ?? p.nmax,
    tMax: p.tMax ?? p.tmax,
    codOrigenes: p.codOrigenes ?? [],
  };
}

// ---------- Pedidos ----------
export const listarPedidos = (pagina, tamanio) => listar("pedidos", pagina, tamanio);
export const filtrarPedidos = (modelo, pagina, tamanio) => filtrar("pedidos", modelo, pagina, tamanio);
// Solo OPERACION, ACTIVO y sin vuelos ya despegados
export const cancelarPedido = (codigo) => post("/pedidos/cancelar", { codigo });

// ---------- Páginas con total (tablas paginadas desde el servidor) ----------
export const filtrarPedidosPagina = (modelo, pagina, tamanio) => filtrarPagina("pedidos", modelo, pagina, tamanio);
export const listarEventosPagina = (pagina, tamanio) => listarPagina("eventos", pagina, tamanio);
export const filtrarUsuariosPagina = (modelo, pagina, tamanio) => filtrarPagina("usuarios", modelo, pagina, tamanio);
// filtros: { texto, codOrigen, codDestino, orden }
export async function buscarPlanesPagina(filtros, pagina, tamanio) {
  const r = await post("/planes/buscar", { ...filtros, pagina, tamanio });
  return { filas: r.dtos ?? [], total: typeof r.total === "number" ? r.total : null };
}

// ---------- Búsquedas paginadas en BD (LIKE) ----------
async function buscarPagina(recurso, { texto = "", filtro, continente, estado, tipo } = {}, pagina, tamanio) {
  const r = await post(`/${recurso}/buscar`, { texto: texto.trim() || null, filtro: filtro || null, continente: continente || null, estado: estado || null, tipo: tipo || null, pagina, tamanio });
  return { filas: r.dtos ?? [], total: typeof r.total === "number" ? r.total : null };
}
export const buscarPaisesPagina = (f, pagina, tamanio) => buscarPagina("paises", f, pagina, tamanio);
export const buscarAeropuertosPagina = (f, pagina, tamanio) => buscarPagina("aeropuertos", f, pagina, tamanio);
export const buscarEventosPagina = (f, pagina, tamanio) => buscarPagina("eventos", f, pagina, tamanio);
export const listarContinentes = () => post("/paises/continentes");

// ---------- Bajas: el botón solo deja la solicitud; el server la completa cuando nada lo usa (ver listarProcesos) ----------
export const desactivarPais = (nombre) => post("/paises/deshabilitar", { codigo: nombre });
export const reactivarPais = (nombre) => post("/paises/reactivar", { codigo: nombre });
export const eliminarPais = (nombre) => post("/paises/eliminar", { codigo: nombre });
export const desactivarPlan = (codigo) => post("/planes/deshabilitar", { codigo });
export const reactivarPlan = (codigo) => post("/planes/reactivar", { codigo });
export const eliminarPlan = (codigo) => post("/planes/eliminar", { codigo });
export const eliminarAeropuerto = (codigo) => post("/aeropuertos/eliminar", { codigo });
export const anularEvento = (codigo) => post("/eventos/deshabilitar", { codigo });

// ---------- Eventos de aeropuerto: cierre, reapertura y cambios de sede ----------
export const buscarEventosAeropuertoPagina = (f, pagina, tamanio) => buscarPagina("eventos-aeropuerto", f, pagina, tamanio);
export const registrarEventoAeropuerto = (dto) => post("/eventos-aeropuerto/registrar", dto);
export const anularEventoAeropuerto = (codigo) => post("/eventos-aeropuerto/anular", { codigo });

// Lo que el server todavía está completando: [{ clave, tipo, codigo, titulo, detalle }]
export const listarProcesos = async () => (await post("/procesos/listar")).procesos ?? [];

// Demos abiertas y su rastro (solo administrador)
export const listarDemosPagina = (pagina, tamanio) => listarPagina("demos", pagina, tamanio);
