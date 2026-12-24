import React, { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar/navbar";
import { useAuth } from "../auth/AuthContext";
import { navDe } from "./navegacion";
import { iniciarDatosCliente } from "../pages/cliente/datosCliente";
import "./layouts.scss";

// Logo (inicio) a la izquierda, opciones del rol al centro y la cuenta a la derecha
export default function ClienteLayout() {
  const { usuario, codigoDemo, logout } = useAuth();
  const navigate = useNavigate();
  // Directo al inicio, sin modal ni pantalla de bloqueo
  const salir = async () => { navigate("/", { replace: true }); await logout(); };
  // Al iniciar sesión (o recargar) se pide la operación del cliente una vez; luego llega en vivo
  useEffect(() => { iniciarDatosCliente(usuario?.codigo, codigoDemo); }, [usuario?.codigo, codigoDemo]);
  return (
    <div className="layout layout--app">
      <Navbar items={navDe(usuario)} usuario={usuario} onLogout={salir} cuenta="/cliente/cuenta" />
      <main className="layout-main"><Outlet /></main>
    </div>
  );
}
