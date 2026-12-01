import React from "react";
import { Outlet } from "react-router-dom";
import AuthModal from "../auth/modal/AuthModal";
import PanelTareas from "../tareas/PanelTareas";

// Raíz de todas las rutas: el modal de acceso y el panel global de tareas viven aquí (sobre cualquier página)
export default function RootLayout() {
  return (
    <>
      <Outlet />
      <AuthModal />
      <PanelTareas />
    </>
  );
}
