import React from "react";
import { Outlet, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar/navbar";
import { useAuth } from "../auth/AuthContext";
import { useTareas } from "../tareas/TareasContext";
import { navDe } from "./navegacion";
import "./layouts.scss";

// Logo (inicio) a la izquierda, opciones del rol al centro y la cuenta a la derecha
export default function AdminLayout() {
  const { usuario, logout } = useAuth();
  const { pedirSalida } = useTareas();
  const navigate = useNavigate();
  // Con tareas en curso pregunta antes si dejarlas corriendo en el server
  const salir = () => pedirSalida(async () => { await logout(); navigate("/"); });
  return (
    <div className="layout layout--app">
      <Navbar items={navDe(usuario)} usuario={usuario} onLogout={salir} cuenta="/admin/cuenta" />
      <main className="layout-main"><Outlet /></main>
    </div>
  );
}
