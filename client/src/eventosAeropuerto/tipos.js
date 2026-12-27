export const TIPOS_AEROPUERTO = {
  CIERRE: { sujeto: "El cierre", genero: "o", tono: "alerta", texto: "Cierre", ayuda: "Desde esa hora no se planifican envíos que pasen por aquí. Los envíos ya aceptados llegan con normalidad y recién entonces se cierra. Para volver a abrirlo registra una reapertura." },
  REAPERTURA: { sujeto: "La reapertura", genero: "a", tono: "ok", texto: "Reapertura", ayuda: "Desde esa hora el aeropuerto vuelve a recibir y despachar envíos." },
  DESIGNACION_SEDE: { sujeto: "La designación de sede", genero: "a", tono: "info", texto: "Designación de sede", ayuda: "Desde esa hora despacha envíos. Los pedidos que iban hacia aquí y aún no tenían ruta se entregan al instante." },
  RETIRO_SEDE: { sujeto: "El retiro de sede", genero: "o", tono: "aviso", texto: "Retiro de sede", ayuda: "Deja de despachar envíos cuando salga lo que ya tenía asignado. Siempre debe quedar al menos una sede." },
};

export const ESTADOS_EVENTO = { PROGRAMADO: ["info", "Programado"], EN_PROCESO: ["aviso", "En proceso"], APLICADO: ["ok", "Aplicado"], ANULADO: ["neutro", "Anulado"] };
