import React, { createContext, useCallback, useContext, useMemo } from "react";
import { emitir } from "../auth/eventos";

/**
 * Avisos de la app. Ya no hay snackbars: cada aviso se muestra como una tarea corta en el panel global de tareas
 * (tareas/TareasContext.jsx escucha el evento "aviso"). La API se mantiene: notify(tipo, mensaje).
 * tipo: success | info | warning | danger
 */
const NotificationContext = createContext({ notify: () => {} });

export function NotificationProvider({ children }) {
  const notify = useCallback((type, message) => {
    if (message) emitir("aviso", { type, message: String(message) });
  }, []);
  const value = useMemo(() => ({ notify }), [notify]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export const useNotify = () => useContext(NotificationContext).notify;
