import { post } from "./http";

// Todas devuelven el AuthenticationResponse completo (usuario, tokens, segundosParaReenvio, requiereDatos...)
export const iniciarSesion = (correo, contrasenia, codigoDemo = null) => post("/auth/iniciar-sesion", { correo, contrasenia, codigoDemo });
export const iniciarSesionGoogle = (credencial, datos = {}) => post("/auth/google", { credencial, ...datos });
export const cerrarSesion = (tokenRefresco) => post("/auth/cerrar-sesion", { tokenRefresco });

export const registrar = (datos) => post("/auth/registrar", datos);
export const verificarRegistro = (correo, codigo) => post("/auth/registrar/verificar", { correo, codigo });
export const reenviarCodigo = (correo, proposito) => post("/auth/codigo/reenviar", { correo, proposito });

export const olvideContrasenia = (correo) => post("/auth/contrasenia/olvido", { correo });
export const restablecerContrasenia = (datos) => post("/auth/contrasenia/restablecer", datos);

// Mi cuenta (requiere sesión)
export const obtenerMiCuenta = () => post("/auth/mi-cuenta");
export const actualizarPerfil = (datos) => post("/auth/mi-cuenta/perfil", datos);
export const cambiarContrasenia = (datos) => post("/auth/mi-cuenta/contrasenia", datos);

// Eliminar mi cuenta (cliente): con contraseña o, si solo usa Google, con un código enviado a su correo
export const pedirCodigoDeEliminacion = () => post("/auth/mi-cuenta/eliminar/codigo");
export const eliminarMiCuenta = (datos) => post("/auth/mi-cuenta/eliminar", datos);
export const reactivarMiCuenta = () => post("/auth/mi-cuenta/reactivar");

// Países para el registro (público): solo los que siguen activos
export const listarPaisesPublico = async () => ((await post("/paises/listar", { pagina: 0, tamanio: 500 })).dtos ?? []).filter((p) => !p.estado || p.estado === "ACTIVO");
