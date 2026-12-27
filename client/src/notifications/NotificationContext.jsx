import React, { createContext, useCallback, useContext, useMemo } from "react";
import { emitir } from "../auth/eventos";

/**
 * Avisos de la app: cada uno se muestra como una actividad corta, ya terminada, en el panel global
 * (tareas/TareasContext.jsx escucha el evento "aviso"). notify(tipo, título, detalle); tipo: success | warning.
 * Los errores van con avisarError (tareas/bus.js), que permite reintentar.
 */
const NotificationContext = createContext({ notify: () => {} });

export function NotificationProvider({ children }) {
  const notify = useCallback((type, titulo, detalle) => {
    if (titulo) emitir("aviso", { type, titulo, detalle });
  }, []);
  const value = useMemo(() => ({ notify }), [notify]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export const useNotify = () => useContext(NotificationContext).notify;
