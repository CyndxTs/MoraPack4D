import React, { useEffect } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { RUTA_INICIO_POR_ROL, puedeEntrar } from "./session";
import "./requireRole.scss";

// Protege un grupo de rutas. Sesión expirada: pantalla de bloqueo + modal de acceso en la misma URL.
// Sin sesión por otra causa (recargar la página, cerrar sesión, entrar por enlace): al inicio sin sesión.
// Con otro rol: a su inicio.
export default function RequireRole({ roles, children }) {
  const { usuario, abrirAuth, modal, estaSaliendo, expirada } = useAuth();
  const location = useLocation();
  const desde = location.pathname + location.search;

  useEffect(() => {
    if (!usuario && expirada && !modal && !estaSaliendo()) abrirAuth("login", { desde });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario]);

  if (!usuario && !expirada) return <Navigate to="/" replace />;
  if (!usuario) {
    return (
      <div className="acceso-requerido">
        <div className="acceso-requerido__card">
          <span className="acceso-requerido__icono" aria-hidden="true">🔒</span>
          <h2>Esta sección requiere iniciar sesión</h2>
          <p>Ingresa con tu cuenta para continuar donde estabas.</p>
          <button type="button" onClick={() => abrirAuth("login", { desde })}>Iniciar sesión</button>
          <Link to="/" replace className="acceso-requerido__volver">← Volver al inicio</Link>
        </div>
      </div>
    );
  }
  if (!puedeEntrar(usuario, roles)) {
    return <Navigate to={RUTA_INICIO_POR_ROL[usuario.tipoUsuario] ?? "/"} replace />;
  }
  return children;
}
