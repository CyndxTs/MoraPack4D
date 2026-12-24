/**
 * Definición única de los parámetros: nombre, rango (las mismas reglas que valida el server) y control.
 * La usan la pantalla del administrador y la configuración de una simulación.
 *  - campo: true = campo numérico; si no, deslizador (min/max/paso u opciones)
 */
export const PARAMETROS = {
  // Sistema
  maxSimulacionesUsuario: { etiqueta: "Simulaciones simultáneas por trabajador", min: 1, max: 3, paso: 1 },
  maxImportacionesUsuario: { etiqueta: "Importaciones simultáneas por trabajador", min: 1, max: 3, paso: 1 },
  maxExportacionesUsuario: { etiqueta: "Reportes simultáneos por trabajador", min: 1, max: 3, paso: 1 },
  maxFallosSesion: { etiqueta: "Límite de fallos al iniciar sesión", min: 3, max: 5, paso: 1 },
  minutosBloqueoSesion: { etiqueta: "Tiempo de espera tras los fallos", opciones: [5, 10, 15], unidad: "min" },
  maxDemos: { etiqueta: "Cantidad máxima de demos en paralelo", min: 1, max: 5, paso: 1 },
  horasBorrarDemo: { etiqueta: "Borrar una demo sin uso después de", opciones: [1, 6, 12, 24, 48, 72], unidad: "h", ayuda: "Cuenta desde que nadie la usa ni tiene tareas en proceso." },
  maxPedidosDemo: { etiqueta: "Máximo de pedidos por demo", opciones: [500, 1000, 1500, 2000] },
  maxEventosDemo: { etiqueta: "Máximo de eventos por demo", opciones: [100, 200, 300, 400, 500] },
  // Automatización de la Operación
  minutosEsperaReplanificacion: { etiqueta: "Espera antes de replanificar", min: 5, max: 30, paso: 5, unidad: "min" },
  minutosUmbralReplanificacion: { etiqueta: "Margen de seguridad antes del despegue", min: 5, max: 10, paso: 1, unidad: "min", ayuda: "Lo que despega dentro de este margen ya no se cambia al replanificar." },
  minutosEsperaPurga: { etiqueta: "Frecuencia de limpieza", min: 60, max: 180, paso: 15, unidad: "min" },
  diasConservacion: { etiqueta: "Tiempo de conservación de datos terminados", opciones: [7, 14, 21, 28], unidad: "días", ayuda: "Después se borran las rutas, vuelos y lotes de los pedidos entregados. El pedido se conserva." },
  // Entregas y Pedidos
  maxDiasEntregaIntracontinental: { etiqueta: "Plazo de entrega en el mismo continente", min: 1, max: 7, paso: 1, unidad: "días" },
  maxDiasEntregaIntercontinental: { etiqueta: "Plazo de entrega entre continentes", min: 1, max: 7, paso: 1, unidad: "días" },
  minHorasEstancia: { etiqueta: "Tiempo de estancia mínimo en escala", min: 1, max: 24, paso: 1, unidad: "h", campo: true },
  maxHorasEstancia: { etiqueta: "Tiempo de estancia máximo en escala", min: 1, max: 24, paso: 1, unidad: "h", campo: true },
  maxHorasRecojo: { etiqueta: "Tiempo para recoger en destino", min: 1, max: 12, paso: 1, unidad: "h", campo: true },
  precioProducto: { etiqueta: "Precio por producto", min: 0.01, max: 99999999.99, paso: 0.01, unidad: "USD", campo: true },
  maxPedidosEnCursoCliente: { etiqueta: "Máximo de pedidos en curso por cliente", min: 1, max: 10, paso: 1 },
  maxProductosPedido: { etiqueta: "Máximo de productos por pedido", min: 1, max: 999, paso: 1, campo: true },
  horasLimiteCancelacion: { etiqueta: "Límite para cancelar antes del vuelo", min: 1, max: 6, paso: 1, unidad: "h", ayuda: "Dentro de este tiempo el pedido se prepara para el despegue y ya no se cancela." },
  // Motor de Planificación (GVNS)
  probabilidadReplanificacion: { etiqueta: "Probabilidad de replanificación aleatoria", min: 0.05, max: 0.5, paso: 0.05, ayuda: "Qué tan seguido se busca otra ruta para un envío que ya tenía una." },
  iMax: { etiqueta: "Intentos máximos de exploración inicial (iMax)", min: 1, max: 5, paso: 1, ayuda: "Cuántos planes prueba antes de quedarse con el que tenga menos pedidos sin atender." },
  factorDeLejania: { etiqueta: "Factor de lejanía", min: 0.001, max: 0.02, paso: 0.0005, ayuda: "Cuánto pesa la distancia al destino al elegir el siguiente vuelo." },
  dMin: { etiqueta: "Diferencia mínima considerable (dMin)", min: 0.005, max: 0.05, paso: 0.005, ayuda: "Mejora mínima para considerar que un plan es mejor que otro." },
  eleMin: { etiqueta: "Nivel mínimo de búsqueda local (ℓ mín.)", min: 1, max: 3, paso: 1, ayuda: "Cuántas rutas de un pedido se reacomodan a la vez, al empezar." },
  eleMax: { etiqueta: "Nivel máximo de búsqueda local (ℓ máx.)", min: 1, max: 3, paso: 1, ayuda: "Cuántas rutas de un pedido se reacomodan a la vez, como máximo." },
  kMin: { etiqueta: "Nivel mínimo de perturbación (k mín.)", min: 3, max: 7, paso: 1, ayuda: "Cuántos cambios al azar se hacen para buscar planes distintos, al empezar." },
  kMax: { etiqueta: "Nivel máximo de perturbación (k máx.)", min: 3, max: 7, paso: 1, ayuda: "Cuántos cambios al azar se hacen para buscar planes distintos, como máximo." },
  nMax: { etiqueta: "Intentos por nivel de perturbación (nMax)", min: 5, max: 10, paso: 1, ayuda: "Cuántas veces reintenta antes de subir la intensidad." },
  tMax: { etiqueta: "Tiempo máximo de exploración global (tMax)", min: 5, max: 30, paso: 5, unidad: "s", ayuda: "Segundos que puede dedicar a mejorar el plan." },
  factorDeUmbralDeAberracion: { etiqueta: "Factor de umbral de aberración", min: 1.005, max: 1.05, paso: 0.005, ayuda: "Cuánto puede empeorar un plan de prueba antes de descartarlo." },
};

export const FACTORES = ["factorDeUtilizacionTemporal", "factorDeDesviacionEspacial", "factorDeDisposicionOperacional"];
export const ETIQUETAS_FACTORES = ["Utilización temporal", "Desviación espacial", "Disposición operacional"];
export const AYUDA_FACTORES = "Cuánto importa cada medida en la nota del plan.";
export const NOTA_GVNS = "Los ajustes de mejora se aplican cuando la optimización avanzada está encendida.";
// Los tres primeros se usan siempre; el resto son los ajustes de mejora
export const GVNS_SIEMPRE = ["probabilidadReplanificacion", "iMax", "factorDeLejania"];
export const GVNS_MEJORA = ["dMin", "eleMin", "eleMax", "kMin", "kMax", "nMax", "tMax", "factorDeUmbralDeAberracion"];

// Errores por campo; vacío = válido. 'claves' limita la revisión (la simulación solo usa una parte)
export function validarParametros(p, claves = Object.keys(PARAMETROS)) {
  const e = {};
  claves.forEach((k) => {
    const r = PARAMETROS[k];
    const v = Number(p[k]);
    if (p[k] === "" || p[k] == null || !Number.isFinite(v)) e[k] = "Escribe un valor.";
    else if (r.opciones) { if (!r.opciones.includes(v)) e[k] = `Debe ser uno de estos valores: ${r.opciones.join(", ")}.`; }
    else if (v < r.min - 1e-9 || v > r.max + 1e-9) e[k] = `Debe estar entre ${r.min} y ${r.max}.`;
    else if (r.paso === 1 && !Number.isInteger(v)) e[k] = "Debe ser un número entero.";
  });
  if (!e.minHorasEstancia && !e.maxHorasEstancia && Number(p.minHorasEstancia) >= Number(p.maxHorasEstancia)) {
    e.minHorasEstancia = "Debe ser menor que la estancia máxima.";
    e.maxHorasEstancia = "Debe ser mayor que la estancia mínima.";
  }
  if (Number(p.eleMin) > Number(p.eleMax)) e.eleMin = "El mínimo no puede superar al máximo.";
  if (Number(p.kMin) > Number(p.kMax)) e.kMin = "El mínimo no puede superar al máximo.";
  if (Math.abs(FACTORES.reduce((s, k) => s + Number(p[k] || 0), 0) - 10000) > 0.5) e.factores = "Los tres factores deben sumar 10 000.";
  return e;
}
