import { useEffect, useRef } from "react";
import { useTareas, ETIQUETA_TIPO } from "../tareas/TareasContext";

// Las importaciones ahora viven en el panel global de tareas (tareas/TareasContext.jsx). Se mantienen estos
// hooks para las pantallas que ya los usan.
export { ETIQUETA_TIPO };

export function useImportaciones() {
  const { iniciar, alTerminar } = useTareas();
  return { iniciar, alTerminar };
}

// Ejecuta fn(tipo, estadoFinal) cuando termina una importación de alguno de los tipos dados
export function useAlTerminarImportacion(tipos, fn) {
  const { alTerminar } = useImportaciones();
  const ref = useRef(fn);
  ref.current = fn;
  const clave = [].concat(tipos).join(",");
  useEffect(() => alTerminar((tipo, fin) => { if (clave.split(",").includes(tipo)) ref.current(tipo, fin); }), [alTerminar, clave]);
}
