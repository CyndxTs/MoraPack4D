import { useCallback, useEffect, useRef, useState } from "react";
import { escuchar } from "../auth/eventos";
import { avisarError } from "../tareas/bus";

/**
 * Catálogos chicos que se piden completos (aeropuertos, países). Se guardan en memoria durante la sesión:
 *  - se piden la primera vez que una pantalla los necesita (tras iniciar sesión o recargar la página),
 *  - cambiar de pantalla y volver NO los vuelve a pedir,
 *  - se recargan con el botón de recargar, tras una importación o tras una acción que los cambia (invalidarCatalogo).
 * Una sola petición a la vez por catálogo: quien llama mientras hay una en curso recibe esa misma.
 */
const cache = new Map();      // clave -> datos
const enCurso = new Map();    // clave -> Promise
const oyentes = new Set();    // fn(clave)

const limpiar = () => { cache.clear(); enCurso.clear(); };
escuchar("logout", limpiar);
escuchar("sesion-expirada", limpiar);

export function cargarCatalogo(clave, cargar, { forzar = false } = {}) {
  if (!forzar && cache.has(clave)) return Promise.resolve(cache.get(clave));
  if (enCurso.has(clave)) return enCurso.get(clave);
  const p = Promise.resolve()
    .then(cargar)
    .then((datos) => { cache.set(clave, datos); oyentes.forEach((fn) => fn(clave, "listo")); return datos; })
    .finally(() => enCurso.delete(clave));
  enCurso.set(clave, p);
  return p;
}

// Marca el catálogo como desactualizado: las pantallas abiertas lo vuelven a pedir; las demás, al entrar
export function invalidarCatalogo(clave) {
  cache.delete(clave);
  oyentes.forEach((fn) => fn(clave, "invalidado"));
}

export function useCatalogo(clave, cargar, { tituloError } = {}) {
  const [datos, setDatos] = useState(() => cache.get(clave) ?? null);
  const [cargando, setCargando] = useState(() => !cache.has(clave));
  const cargarRef = useRef(cargar);
  cargarRef.current = cargar;

  const pedir = useCallback((forzar) => {
    setCargando(true);
    return cargarCatalogo(clave, () => cargarRef.current(), { forzar })
      .then((d) => { setDatos(d); return d; })
      .catch((e) => { if (tituloError) avisarError(tituloError, e, () => pedir(true)); })
      .finally(() => setCargando(false));
  }, [clave, tituloError]);

  useEffect(() => {
    if (cache.has(clave)) { setDatos(cache.get(clave)); setCargando(false); } else pedir(false);
    const fn = (c, tipo) => {
      if (c !== clave) return;
      if (tipo === "listo") setDatos(cache.get(clave));
      else pedir(false);
    };
    oyentes.add(fn);
    return () => oyentes.delete(fn);
  }, [clave, pedir]);

  const recargar = useCallback(() => pedir(true), [pedir]);
  return { datos: datos ?? [], cargando, recargar };
}
