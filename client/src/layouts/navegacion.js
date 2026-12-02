import { ROLES } from "../auth/session";

// Opciones del espacio de cada rol (centro de la barra). El logo de MoraPack es el inicio para todos.
export const NAV_POR_ROL = {
  [ROLES.CLIENTE]: [
    { to: "/cliente", label: "Mis envíos", end: true },
    { to: "/cliente/pedidos/nuevo", label: "Nuevo pedido" },
  ],
  [ROLES.TRABAJADOR]: [
    { to: "/trabajador", label: "Operación", end: true },
    { to: "/trabajador/simulacion", label: "Simulación" },
    { to: "/trabajador/pedidos", label: "Pedidos" },
    { to: "/trabajador/planes", label: "Planes" },
    { to: "/trabajador/eventos", label: "Eventos" },
  ],
  [ROLES.ADMINISTRADOR]: [
    { to: "/admin", label: "Parámetros", end: true },
    { to: "/admin/ubicaciones", label: "Países" },
    { to: "/admin/aeropuertos", label: "Aeropuertos" },
    { to: "/admin/usuarios", label: "Usuarios" },
  ],
};

export const navDe = (usuario) => (usuario ? NAV_POR_ROL[usuario.tipoUsuario] ?? [] : []);
