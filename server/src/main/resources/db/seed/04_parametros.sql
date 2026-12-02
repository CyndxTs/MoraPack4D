-- =====================================================================================
--  MoraPack4D - DML: parámetros iniciales (fila única, id = 1)
--  - Las sedes NO van aquí: son AEROPUERTO.es_sede. Las marca el administrador en "Aeropuertos y sedes"
--    (o el archivo de aeropuertos, si la línea termina con la palabra SEDE).
-- =====================================================================================

INSERT INTO `PARAMETROS` (
  `id`,
  `max_dias_entrega_intracontinental`, `max_dias_entrega_intercontinental`,
  `max_horas_recojo`, `max_horas_estancia`, `min_horas_estancia`,
  `prob_replanificacion`,
  `d_min`, `i_max`, `ele_min`, `ele_max`, `k_min`, `k_max`, `n_max`, `t_max`,
  `f_ua`, `f_ut`, `f_de`, `f_do`, `f_lj`,
  `replanificacion_automatica`, `replanificar_al_registrar_pedido`, `replanificar_al_registrar_evento`,
  `minutos_espera_replanificacion`, `minutos_umbral_replanificacion`,
  `purga_automatica`, `minutos_espera_purga`, `verificar_salud`,
  `max_simulaciones_usuario`, `max_importaciones_usuario`, `max_exportaciones_usuario`,
  `precio_producto`, `max_pedidos_en_curso_cliente`
) VALUES (
  1,
  2, 3,
  2.0, 12.0, 1.0,
  0.350,
  0.015, 2, 1, 3, 3, 5, 5, 15,
  1.015, 5000.0, 2000.0, 3000.0, 0.0085,
  FALSE, FALSE, FALSE,
  15, 5,
  TRUE, 60, TRUE,
  3, 5, 5,
  69.67, 10
);
