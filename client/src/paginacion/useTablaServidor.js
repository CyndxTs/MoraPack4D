import { useCallback, useEffect, useRef, useState } from "react";
import { usePaginado } from "./usePaginado";
import { ponerTarea } from "../tareas/bus";

const ESPERA_BUSQUEDA_MS = 450;

/**
 * Tabla paginada desde el servidor (10 por página, bloques de 30) con búsqueda LIKE en BD:
 * se aplica sola tras dejar de escribir, al presionar Enter o al limpiarla con la X.
 * 'filtros' del panel se aplican con "Aplicar filtros". 'recargar' bloquea el botón y levanta una tarea
 * en el panel global hasta que los datos vuelven.
 * cargar(consulta, paginaServidor, tamanioServidor) -> Promise<{ filas, total }>; consulta = { texto, ...filtros }
 */
export function useTablaServidor({ recurso, etiqueta, cargar, filtrosIniciales = {}, onError }) {
  const [texto, setTexto] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] = useState(filtrosIniciales);
  const temporizador = useRef(null);

  const cambiarTexto = useCallback((v) => {
    setTexto(v);
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setBusqueda(v.trim()), ESPERA_BUSQUEDA_MS);
  }, []);
  const aplicarTexto = useCallback(() => { clearTimeout(temporizador.current); setBusqueda(texto.trim()); }, [texto]);
  const limpiarTexto = useCallback(() => { clearTimeout(temporizador.current); setTexto(""); setBusqueda(""); }, []);
  useEffect(() => () => clearTimeout(temporizador.current), []);

  const consulta = { texto: busqueda, ...filtros };
  const paginado = usePaginado({ recurso, filtros: consulta, cargarBloque: (p, t) => cargar(consulta, p, t), onError });

  // Recarga manual: botón bloqueado + tarea "Recargando ..." hasta que la tabla vuelve
  const [recargando, setRecargando] = useState(false);
  const vioCarga = useRef(false);
  const idTarea = `recarga:${recurso}`;
  const recargar = useCallback(() => {
    if (recargando) return;
    vioCarga.current = false;
    setRecargando(true);
    ponerTarea(idTarea, { titulo: `Recargando ${etiqueta}`, estado: "cargando" });
    paginado.recargar();
  }, [recargando, idTarea, etiqueta, paginado]);
  useEffect(() => {
    if (!recargando) return;
    if (paginado.cargando) { vioCarga.current = true; return; }
    if (vioCarga.current) {
      setRecargando(false);
      ponerTarea(idTarea, { titulo: `Recargando ${etiqueta}`, detalle: "La tabla tiene los datos más recientes.", estado: "ok" });
    }
  }, [recargando, paginado.cargando, idTarea, etiqueta]);

  return { ...paginado, texto, cambiarTexto, aplicarTexto, limpiarTexto, busqueda, filtros, setFiltros, recargar, recargando };
}
