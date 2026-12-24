import React, { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar/navbar";
import { useAuth } from "../auth/AuthContext";
import { useTareas } from "../tareas/TareasContext";
import { navDe } from "./navegacion";
import { iniciarDatosOperacion } from "../operacion/datosOperacion";
import { obtenerParametros } from "../api/catalogos";
import { aplicarAlertas } from "../scenario/alertas";
import "./layouts.scss";

// Logo (inicio) a la izquierda, opciones del rol al centro y la cuenta a la derecha
export default function TrabajadorLayout() {
  const { usuario, logout } = useAuth();
  const { pedirSalida } = useTareas();
  const navigate = useNavigate();
  // Directo al inicio (sin pasar por la pantalla de bloqueo). Con tareas en curso pregunta antes si dejarlas corriendo
  const salir = () => pedirSalida(async () => { navigate("/", { replace: true }); await logout(); });
  // La operación se pide una vez al iniciar sesión (o recargar); luego solo cambia por replanificaciones
  useEffect(() => { iniciarDatosOperacion(usuario?.codigo); }, [usuario?.codigo]);
  // Niveles de ocupación (colores del mapa) que fijó el administrador
  useEffect(() => { if (usuario?.codigo) obtenerParametros().then(aplicarAlertas).catch(() => {}); }, [usuario?.codigo]);
  return (
    <div className="layout layout--app">
      <Navbar items={navDe(usuario)} usuario={usuario} onLogout={salir} cuenta="/trabajador/cuenta" />
      <main className="layout-main"><Outlet /></main>
    </div>
  );
}
