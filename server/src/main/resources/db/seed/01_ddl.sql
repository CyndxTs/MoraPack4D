-- =====================================================================================
--  MoraPack4D - DDL
--  - Sin schema fijo: se ejecuta sobre la BD indicada en la URL JDBC (local o TiDB Cloud).
--  - Todas las fechas/horas se guardan en UTC. Convención: fh_ = DATETIME, f_ = DATE, h_ = TIME.
--  - duracion (PLAN, RUTA) se expresa en horas (DOUBLE).
--  - Espacios: PEDIDO, EVENTO_VUELO y EVENTO_AEROPUERTO llevan `espacio`: 'REAL' o el código de un visitante demo
--    ('DEMO-XXXXXXXXXX'). Junto con `tipo_escenario` da los cuatro escenarios (operación/simulación, real/demo).
--    Rutas, vuelos, lotes y registros pertenecen al espacio de su pedido.
--  - Desactivar: nadie se desactiva al instante. PAIS y PLAN pasan por `estado` ACTIVO -> EN_BAJA -> INACTIVO,
--    AEROPUERTO se cierra y se abre con EVENTO_AEROPUERTO y USUARIO usa `en_baja`; un proceso del server lo completa.
--  - Eliminar (borrado lógico): PAIS, AEROPUERTO, PLAN y EVENTO_VUELO tienen `habilitado`. Un registro deshabilitado
--    desaparece de las vistas y deja libre su identificador: su unicidad se valida sobre una columna generada que
--    vale NULL cuando está deshabilitado (los NULL no chocan en un índice único). USUARIO usa estado = 'DISABLED' y
--    PEDIDO estado = 'CANCELADO'.
-- =====================================================================================
SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0;

DROP TABLE IF EXISTS `PEDIDO_TRAMO`;
DROP TABLE IF EXISTS `RUTA_POR_VUELO`;
DROP TABLE IF EXISTS `REGISTRO`;
DROP TABLE IF EXISTS `LOTE`;
DROP TABLE IF EXISTS `SEGMENTACION`;
DROP TABLE IF EXISTS `PEDIDO`;
DROP TABLE IF EXISTS `RUTA`;
DROP TABLE IF EXISTS `VUELO`;
DROP TABLE IF EXISTS `EVENTO`;
DROP TABLE IF EXISTS `EVENTO_VUELO`;
DROP TABLE IF EXISTS `EVENTO_AEROPUERTO`;
DROP TABLE IF EXISTS `RESUMEN_PLAN`;
DROP TABLE IF EXISTS `VISITA_DEMO`;
DROP TABLE IF EXISTS `PLAN`;
DROP TABLE IF EXISTS `AEROPUERTO`;
DROP TABLE IF EXISTS `VERIFICACION_CORREO`;
DROP TABLE IF EXISTS `SESION`;
DROP TABLE IF EXISTS `USUARIO`;
DROP TABLE IF EXISTS `CLIENTE`;
DROP TABLE IF EXISTS `TRABAJADOR`;
DROP TABLE IF EXISTS `ADMINISTRADOR`;
DROP TABLE IF EXISTS `PAIS`;
DROP TABLE IF EXISTS `CONTINENTE`;
DROP TABLE IF EXISTS `PARAMETROS`;

-- -----------------------------------------------------
-- CONTINENTE
-- -----------------------------------------------------
CREATE TABLE `CONTINENTE` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(30) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_CONTINENTE_NOMBRE` (`nombre`)
);

-- -----------------------------------------------------
-- PAIS (países soportados por el sistema)
-- -----------------------------------------------------
CREATE TABLE `PAIS` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(30) NOT NULL,
  `huso_horario` INT NOT NULL,
  `id_continente` INT UNSIGNED NOT NULL,
  `estado` ENUM('ACTIVO', 'EN_BAJA', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  `habilitado` TINYINT(1) NOT NULL DEFAULT 1,
  `nombre_activo` VARCHAR(30) GENERATED ALWAYS AS (IF(`habilitado` = 1, `nombre`, NULL)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_PAIS_NOMBRE_ACTIVO` (`nombre_activo`),
  INDEX `IDX_PAIS_NOMBRE` (`nombre`),
  INDEX `IDX_PAIS_CONTINENTE` (`id_continente`),
  CONSTRAINT `FK_PAIS_CONTINENTE` FOREIGN KEY (`id_continente`) REFERENCES `CONTINENTE` (`id`)
);

-- -----------------------------------------------------
-- USUARIO (clientes, trabajadores y administradores; los clientes de simulación viven en RAM)
--  - codigo     : CLIENTE '0000001' (7 dígitos) | TRABAJADOR 'TRA0001' | ADMINISTRADOR 'ADM0001'.
--                 Al cambiar de rol se reasigna con el siguiente código libre del rol destino.
--  - contrasenia: NULL si la cuenta se creó con Google y aún no definió una contraseña.
--  - apellidos  : opcional (se completa en "Mi cuenta").
--  - es_demo    : cuentas de demostración (@morapack4d.com). Cada visitante trabaja en su propio espacio.
--  - en_baja    : baja solicitada; se completa cuando terminan sus pedidos o tareas.
--  - fh_eliminacion: solo si el cliente pidió eliminar su cuenta (7 días para reactivarla).
--  - eliminado  : cuenta ya anonimizada (se conserva la fila por sus pedidos).
-- -----------------------------------------------------
CREATE TABLE `USUARIO` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `rol` ENUM('CLIENTE', 'TRABAJADOR', 'ADMINISTRADOR') NOT NULL DEFAULT 'CLIENTE',
  `nombres` VARCHAR(60) NOT NULL,
  `apellidos` VARCHAR(60) NULL DEFAULT NULL,
  `correo` VARCHAR(80) NOT NULL,
  `contrasenia` VARCHAR(255) NULL DEFAULT NULL,
  `estado` ENUM('ONLINE', 'OFFLINE', 'DISABLED') NOT NULL DEFAULT 'OFFLINE',
  `id_pais` INT UNSIGNED NOT NULL,
  `es_demo` TINYINT(1) NOT NULL DEFAULT 0,
  `en_baja` TINYINT(1) NOT NULL DEFAULT 0,
  `fh_eliminacion` DATETIME NULL DEFAULT NULL,
  `eliminado` TINYINT(1) NOT NULL DEFAULT 0,
  `intentos_fallidos` INT NOT NULL DEFAULT 0,
  `fh_bloqueo` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_USUARIO_CODIGO` (`codigo`),
  UNIQUE INDEX `UK_USUARIO_CORREO` (`correo`),
  INDEX `IDX_USUARIO_ROL` (`rol`),
  INDEX `IDX_USUARIO_PAIS` (`id_pais`),
  CONSTRAINT `FK_USUARIO_PAIS` FOREIGN KEY (`id_pais`) REFERENCES `PAIS` (`id`)
);

-- -----------------------------------------------------
-- SESION (una por dispositivo; dura 12 h desde el inicio de sesión, no se extiende)
--  - Solo se guarda el hash SHA-256 del token de refresco.
--  - espacio: 'REAL' o el código del visitante demo.
-- -----------------------------------------------------
CREATE TABLE `SESION` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_usuario` INT UNSIGNED NOT NULL,
  `hash_token` CHAR(64) NOT NULL,
  `dispositivo` VARCHAR(255) NULL DEFAULT NULL,
  `espacio` VARCHAR(20) NOT NULL DEFAULT 'REAL',
  `fh_inicio` DATETIME NOT NULL,
  `fh_expiracion` DATETIME NOT NULL,
  `fh_revocacion` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_SESION_HASH` (`hash_token`),
  INDEX `IDX_SESION_USUARIO` (`id_usuario`),
  INDEX `IDX_SESION_EXPIRACION` (`fh_expiracion`),
  INDEX `IDX_SESION_ESPACIO` (`espacio`),
  CONSTRAINT `FK_SESION_USUARIO` FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO` (`id`) ON DELETE CASCADE
);

-- -----------------------------------------------------
-- VISITA_DEMO (un navegador que entró a la demo; su código es el `espacio` de sus datos)
--  - fh_liberacion : desde cuándo no tiene sesiones ni procesos (desde ahí corre el tiempo para borrarla).
--  - fh_eliminacion: cuándo se borraron sus datos. La fila queda como rastro de la visita.
-- -----------------------------------------------------
CREATE TABLE `VISITA_DEMO` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `roles` VARCHAR(60) NOT NULL,
  `dispositivo` VARCHAR(255) NULL DEFAULT NULL,
  `fh_inicio` DATETIME NOT NULL,
  `fh_ultimo_acceso` DATETIME NOT NULL,
  `fh_liberacion` DATETIME NULL DEFAULT NULL,
  `fh_eliminacion` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_VISITA_DEMO_CODIGO` (`codigo`),
  INDEX `IDX_VISITA_DEMO_ELIMINACION` (`fh_eliminacion`)
);

-- -----------------------------------------------------
-- VERIFICACION_CORREO (códigos de 6 dígitos enviados por correo)
--  - REGISTRO  : guarda los datos del registro pendiente (el USUARIO se crea solo con el código correcto).
--  - RECUPERACION: restablecer contraseña.
--  - ELIMINACION : confirmar que se elimina una cuenta de Google sin contraseña.
--  - Solo se guarda el hash del código. Una fila vigente por (correo, proposito).
-- -----------------------------------------------------
CREATE TABLE `VERIFICACION_CORREO` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `correo` VARCHAR(80) NOT NULL,
  `proposito` ENUM('REGISTRO', 'RECUPERACION', 'ELIMINACION') NOT NULL,
  `hash_codigo` VARCHAR(255) NOT NULL,
  `nombres` VARCHAR(60) NULL DEFAULT NULL,
  `apellidos` VARCHAR(60) NULL DEFAULT NULL,
  `contrasenia` VARCHAR(255) NULL DEFAULT NULL,
  `id_pais` INT UNSIGNED NULL DEFAULT NULL,
  `intentos` INT NOT NULL DEFAULT 0,
  `fh_envio` DATETIME NOT NULL,
  `fh_expiracion` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_VERIFICACION_CORREO_PROPOSITO` (`correo`, `proposito`),
  CONSTRAINT `FK_VERIFICACION_PAIS` FOREIGN KEY (`id_pais`) REFERENCES `PAIS` (`id`)
);

-- -----------------------------------------------------
-- AEROPUERTO
--  - abierto / es_sede: estado vigente en el espacio REAL. Solo los cambia un EVENTO_AEROPUERTO ya aplicado.
-- -----------------------------------------------------
CREATE TABLE `AEROPUERTO` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(4) NOT NULL,
  `ciudad` VARCHAR(30) NOT NULL,
  `alias` VARCHAR(4) NOT NULL,
  `capacidad` INT NOT NULL,
  `latitud_dms` VARCHAR(20) NOT NULL,
  `latitud_dec` DOUBLE NOT NULL,
  `longitud_dms` VARCHAR(20) NOT NULL,
  `longitud_dec` DOUBLE NOT NULL,
  `es_sede` TINYINT(1) NOT NULL DEFAULT 0,
  `abierto` TINYINT(1) NOT NULL DEFAULT 1,
  `id_pais` INT UNSIGNED NOT NULL,
  `habilitado` TINYINT(1) NOT NULL DEFAULT 1,
  `codigo_activo` VARCHAR(4) GENERATED ALWAYS AS (IF(`habilitado` = 1, `codigo`, NULL)) STORED,
  `alias_activo` VARCHAR(4) GENERATED ALWAYS AS (IF(`habilitado` = 1, `alias`, NULL)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_AEROPUERTO_CODIGO_ACTIVO` (`codigo_activo`),
  UNIQUE INDEX `UK_AEROPUERTO_ALIAS_ACTIVO` (`alias_activo`),
  INDEX `IDX_AEROPUERTO_CODIGO` (`codigo`),
  INDEX `IDX_AEROPUERTO_PAIS` (`id_pais`),
  CONSTRAINT `FK_AEROPUERTO_PAIS` FOREIGN KEY (`id_pais`) REFERENCES `PAIS` (`id`)
);

-- -----------------------------------------------------
-- PEDIDO
--  - OPERACION : id_cliente obligatorio (el cliente existe en BD).
--  - SIMULACION: id_cliente NULL; el cliente se identifica por cod_cliente_simulado y se genera en RAM.
--  - estado    : ACTIVO | CANCELADO (por el cliente, antes de que salga su primer vuelo)
--                | CANCELADO_POR_ERROR (no se pudo atender/reatender dentro de su plazo)
--  - cancelacion_solicitada: el cliente canceló mientras corría el algoritmo; se aplica al terminar.
--  - fh_salida / fh_llegada: se copian del plan cuando se borra el detalle (rutas, lotes y registros) del pedido.
-- -----------------------------------------------------
CREATE TABLE `PEDIDO` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `cantidad_solicitada` INT NOT NULL,
  `fh_generacion` DATETIME NOT NULL,
  `fh_procesamiento` DATETIME NULL DEFAULT NULL,
  `fh_expiracion` DATETIME NULL DEFAULT NULL,
  `fue_atendido` TINYINT(1) NOT NULL DEFAULT 0,
  `estado` ENUM('ACTIVO', 'CANCELADO', 'CANCELADO_POR_ERROR') NOT NULL DEFAULT 'ACTIVO',
  `tipo_escenario` ENUM('OPERACION', 'SIMULACION') NOT NULL DEFAULT 'SIMULACION',
  `espacio` VARCHAR(20) NOT NULL DEFAULT 'REAL',
  `cancelacion_solicitada` TINYINT(1) NOT NULL DEFAULT 0,
  `fh_cancelacion` DATETIME NULL DEFAULT NULL,
  `fh_salida` DATETIME NULL DEFAULT NULL,
  `fh_llegada` DATETIME NULL DEFAULT NULL,
  `cod_cliente_simulado` VARCHAR(20) NULL DEFAULT NULL,
  `id_cliente` INT UNSIGNED NULL DEFAULT NULL,
  `id_aeropuerto_destino` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_PEDIDO_CODIGO_ESCENARIO_ESPACIO` (`codigo`, `tipo_escenario`, `espacio`),
  INDEX `IDX_PEDIDO_ESPACIO_ESCENARIO_GENERACION` (`espacio`, `tipo_escenario`, `estado`, `fh_generacion`),
  INDEX `IDX_PEDIDO_CLIENTE` (`id_cliente`),
  INDEX `IDX_PEDIDO_DESTINO` (`id_aeropuerto_destino`),
  CONSTRAINT `FK_PEDIDO_CLIENTE` FOREIGN KEY (`id_cliente`) REFERENCES `USUARIO` (`id`),
  CONSTRAINT `FK_PEDIDO_AEROPUERTO` FOREIGN KEY (`id_aeropuerto_destino`) REFERENCES `AEROPUERTO` (`id`),
  CONSTRAINT `CK_PEDIDO_CLIENTE_ESCENARIO` CHECK (
    (`tipo_escenario` = 'OPERACION' AND `id_cliente` IS NOT NULL) OR
    (`tipo_escenario` = 'SIMULACION' AND `cod_cliente_simulado` IS NOT NULL)
  )
);

-- -----------------------------------------------------
-- SEGMENTACION
-- -----------------------------------------------------
CREATE TABLE `SEGMENTACION` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `fh_aplicacion` DATETIME NOT NULL,
  `fh_sustitucion` DATETIME NULL DEFAULT NULL,
  `id_pedido` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_SEGMENTACION_CODIGO` (`codigo`),
  INDEX `IDX_SEGMENTACION_PEDIDO` (`id_pedido`),
  CONSTRAINT `FK_SEGMENTACION_PEDIDO` FOREIGN KEY (`id_pedido`) REFERENCES `PEDIDO` (`id`)
);

-- -----------------------------------------------------
-- RUTA
-- -----------------------------------------------------
CREATE TABLE `RUTA` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `duracion` DOUBLE NOT NULL,
  `distancia` DOUBLE NOT NULL,
  `fh_salida` DATETIME NOT NULL,
  `fh_llegada` DATETIME NOT NULL,
  `tipo` ENUM('INTRACONTINENTAL', 'INTERCONTINENTAL') NOT NULL,
  `estado` ENUM('REVISION_PENDIENTE', 'FINALIZADA', 'OPERATIVA', 'DESHABILITADA') NOT NULL DEFAULT 'OPERATIVA',
  `id_aeropuerto_origen` INT UNSIGNED NOT NULL,
  `id_aeropuerto_destino` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_RUTA_CODIGO` (`codigo`),
  INDEX `IDX_RUTA_ORIGEN` (`id_aeropuerto_origen`),
  INDEX `IDX_RUTA_DESTINO` (`id_aeropuerto_destino`),
  CONSTRAINT `FK_RUTA_AEROPUERTO_ORIGEN` FOREIGN KEY (`id_aeropuerto_origen`) REFERENCES `AEROPUERTO` (`id`),
  CONSTRAINT `FK_RUTA_AEROPUERTO_DESTINO` FOREIGN KEY (`id_aeropuerto_destino`) REFERENCES `AEROPUERTO` (`id`)
);

-- -----------------------------------------------------
-- LOTE
--  id_ruta NULL solo para entregas directas (pedido de OPERACION cuyo destino es una sede)
-- -----------------------------------------------------
CREATE TABLE `LOTE` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `tamanio` INT NOT NULL,
  `estado` ENUM('PLANIFICADO', 'POR_REPLANIFICAR', 'REPLANIFICADO', 'ENTREGADO') NOT NULL DEFAULT 'PLANIFICADO',
  `id_segmentacion` BIGINT UNSIGNED NOT NULL,
  `id_ruta` BIGINT UNSIGNED NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_LOTE_CODIGO` (`codigo`),
  INDEX `IDX_LOTE_SEGMENTACION` (`id_segmentacion`),
  INDEX `IDX_LOTE_RUTA` (`id_ruta`),
  CONSTRAINT `FK_LOTE_SEGMENTACION` FOREIGN KEY (`id_segmentacion`) REFERENCES `SEGMENTACION` (`id`),
  CONSTRAINT `FK_LOTE_RUTA` FOREIGN KEY (`id_ruta`) REFERENCES `RUTA` (`id`)
);

-- -----------------------------------------------------
-- REGISTRO (log de ingreso/egreso de lotes en aeropuertos; sigue_vigente = soft delete)
--  fh_egreso siempre existe: en destino final = llegada + tiempo de recojo.
-- -----------------------------------------------------
CREATE TABLE `REGISTRO` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `sigue_vigente` TINYINT(1) NOT NULL DEFAULT 1,
  `fh_ingreso` DATETIME NOT NULL,
  `fh_egreso` DATETIME NOT NULL,
  `id_aeropuerto` INT UNSIGNED NOT NULL,
  `id_lote` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_REGISTRO_CODIGO` (`codigo`),
  INDEX `IDX_REGISTRO_AEROPUERTO` (`id_aeropuerto`),
  INDEX `IDX_REGISTRO_LOTE` (`id_lote`),
  CONSTRAINT `FK_REGISTRO_AEROPUERTO` FOREIGN KEY (`id_aeropuerto`) REFERENCES `AEROPUERTO` (`id`),
  CONSTRAINT `FK_REGISTRO_LOTE` FOREIGN KEY (`id_lote`) REFERENCES `LOTE` (`id`)
);

-- -----------------------------------------------------
-- PLAN (plantilla de vuelo diario; horas en UTC)
--  - estado EN_BAJA: no recibe carga nueva; pasa a INACTIVO cuando aterriza su último vuelo con carga.
-- -----------------------------------------------------
CREATE TABLE `PLAN` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `capacidad` INT NOT NULL,
  `duracion` DOUBLE NOT NULL,
  `distancia` DOUBLE NOT NULL,
  `h_salida` TIME NOT NULL,
  `h_llegada` TIME NOT NULL,
  `id_aeropuerto_origen` INT UNSIGNED NOT NULL,
  `id_aeropuerto_destino` INT UNSIGNED NOT NULL,
  `estado` ENUM('ACTIVO', 'EN_BAJA', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  `habilitado` TINYINT(1) NOT NULL DEFAULT 1,
  `codigo_activo` VARCHAR(20) GENERATED ALWAYS AS (IF(`habilitado` = 1, `codigo`, NULL)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_PLAN_CODIGO_ACTIVO` (`codigo_activo`),
  INDEX `IDX_PLAN_CODIGO` (`codigo`),
  INDEX `IDX_PLAN_ORIGEN` (`id_aeropuerto_origen`),
  INDEX `IDX_PLAN_DESTINO` (`id_aeropuerto_destino`),
  CONSTRAINT `FK_PLAN_AEROPUERTO_ORIGEN` FOREIGN KEY (`id_aeropuerto_origen`) REFERENCES `AEROPUERTO` (`id`),
  CONSTRAINT `FK_PLAN_AEROPUERTO_DESTINO` FOREIGN KEY (`id_aeropuerto_destino`) REFERENCES `AEROPUERTO` (`id`)
);

-- -----------------------------------------------------
-- VUELO (instancia de un plan; 1 vuelo activo por día por plan, validado por el algoritmo)
--  capacidad = capacidad de esta instancia (la del plan, o la de un REAJUSTE_CAPACIDAD)
-- -----------------------------------------------------
CREATE TABLE `VUELO` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `capacidad` INT NOT NULL,
  `capacidad_disponible` INT NOT NULL,
  `fh_salida` DATETIME NOT NULL,
  `fh_llegada` DATETIME NOT NULL,
  `id_plan` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_VUELO_CODIGO` (`codigo`),
  INDEX `IDX_VUELO_PLAN` (`id_plan`),
  CONSTRAINT `FK_VUELO_PLAN` FOREIGN KEY (`id_plan`) REFERENCES `PLAN` (`id`)
);

-- -----------------------------------------------------
-- RUTA_POR_VUELO
-- -----------------------------------------------------
CREATE TABLE `RUTA_POR_VUELO` (
  `id_ruta` BIGINT UNSIGNED NOT NULL,
  `id_vuelo` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`id_ruta`, `id_vuelo`),
  INDEX `IDX_RUTA_POR_VUELO_VUELO` (`id_vuelo`),
  CONSTRAINT `FK_RUTA_POR_VUELO_RUTA` FOREIGN KEY (`id_ruta`) REFERENCES `RUTA` (`id`),
  CONSTRAINT `FK_RUTA_POR_VUELO_VUELO` FOREIGN KEY (`id_vuelo`) REFERENCES `VUELO` (`id`)
);

-- -----------------------------------------------------
-- PEDIDO_TRAMO (recorrido de un pedido entregado: un vuelo por lote)
--  Se escribe cuando la limpieza borra el detalle del pedido (lotes, rutas y vuelos): así el cliente siempre puede volver a
--  ver el recorrido y pedir su reporte. Guarda códigos y no llaves: los vuelos y aeropuertos pueden dejar de existir.
-- -----------------------------------------------------
CREATE TABLE `PEDIDO_TRAMO` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `cod_lote` VARCHAR(20) NOT NULL,
  `cantidad` INT NOT NULL,
  `cod_vuelo` VARCHAR(20) NOT NULL,
  `capacidad_vuelo` INT NOT NULL,
  `cod_origen` VARCHAR(4) NOT NULL,
  `cod_destino` VARCHAR(4) NOT NULL,
  `fh_salida` DATETIME NOT NULL,
  `fh_llegada` DATETIME NOT NULL,
  `id_pedido` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `IDX_PEDIDO_TRAMO_PEDIDO` (`id_pedido`),
  CONSTRAINT `FK_PEDIDO_TRAMO_PEDIDO` FOREIGN KEY (`id_pedido`) REFERENCES `PEDIDO` (`id`)
);

-- -----------------------------------------------------
-- EVENTO_VUELO (afecta al vuelo de un plan cuya salida/llegada originales son [fh_inicio, fh_fin], en UTC)
--  - REPROGRAMACION     : fh_nueva_salida y fh_nueva_llegada obligatorias.
--  - CANCELACION        : sin datos adicionales.
--  - REAJUSTE_CAPACIDAD : nueva_capacidad obligatoria.
--  - anulacion_solicitada: se anuló mientras corría el algoritmo; se aplica al terminar.
-- -----------------------------------------------------
CREATE TABLE `EVENTO_VUELO` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `tipo` ENUM('REPROGRAMACION', 'CANCELACION', 'REAJUSTE_CAPACIDAD') NOT NULL DEFAULT 'CANCELACION',
  `fh_inicio` DATETIME NOT NULL,
  `fh_fin` DATETIME NOT NULL,
  `fh_nueva_salida` DATETIME NULL DEFAULT NULL,
  `fh_nueva_llegada` DATETIME NULL DEFAULT NULL,
  `nueva_capacidad` INT NULL DEFAULT NULL,
  `tipo_escenario` ENUM('OPERACION', 'SIMULACION') NOT NULL DEFAULT 'SIMULACION',
  `espacio` VARCHAR(20) NOT NULL DEFAULT 'REAL',
  `anulacion_solicitada` TINYINT(1) NOT NULL DEFAULT 0,
  `id_plan` INT UNSIGNED NOT NULL,
  `habilitado` TINYINT(1) NOT NULL DEFAULT 1,
  `codigo_activo` VARCHAR(20) GENERATED ALWAYS AS (IF(`habilitado` = 1, `codigo`, NULL)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_EVENTO_VUELO_CODIGO_ACTIVO` (`codigo_activo`),
  INDEX `IDX_EVENTO_VUELO_CODIGO` (`codigo`),
  INDEX `IDX_EVENTO_VUELO_PLAN` (`id_plan`),
  INDEX `IDX_EVENTO_VUELO_ESPACIO_INICIO` (`espacio`, `tipo_escenario`, `fh_inicio`),
  CONSTRAINT `FK_EVENTO_VUELO_PLAN` FOREIGN KEY (`id_plan`) REFERENCES `PLAN` (`id`),
  CONSTRAINT `CK_EVENTO_VUELO_TIPO` CHECK (
    (`tipo` = 'CANCELACION') OR
    (`tipo` = 'REPROGRAMACION' AND `fh_nueva_salida` IS NOT NULL AND `fh_nueva_llegada` IS NOT NULL) OR
    (`tipo` = 'REAJUSTE_CAPACIDAD' AND `nueva_capacidad` IS NOT NULL)
  )
);

-- -----------------------------------------------------
-- EVENTO_AEROPUERTO (cambios de un aeropuerto; fechas en UTC)
--  - CIERRE            : deja de recibir envíos. No es temporal: se abre con una REAPERTURA.
--  - REAPERTURA        : vuelve a recibir envíos.
--  - DESIGNACION_SEDE  : empieza a despachar pedidos.
--  - RETIRO_SEDE       : deja de despachar pedidos.
--  - estado: PROGRAMADO (aún no llega fh_inicio) -> EN_PROCESO (espera a que terminen los envíos ya aceptados)
--            -> APLICADO | ANULADO. En SIMULACION los aplica cada simulación con su propio reloj: se quedan PROGRAMADO.
-- -----------------------------------------------------
CREATE TABLE `EVENTO_AEROPUERTO` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(20) NOT NULL,
  `tipo` ENUM('CIERRE', 'REAPERTURA', 'DESIGNACION_SEDE', 'RETIRO_SEDE') NOT NULL,
  `estado` ENUM('PROGRAMADO', 'EN_PROCESO', 'APLICADO', 'ANULADO') NOT NULL DEFAULT 'PROGRAMADO',
  `fh_inicio` DATETIME NOT NULL,
  `fh_registro` DATETIME NOT NULL,
  `fh_aplicacion` DATETIME NULL DEFAULT NULL,
  `tipo_escenario` ENUM('OPERACION', 'SIMULACION') NOT NULL DEFAULT 'OPERACION',
  `espacio` VARCHAR(20) NOT NULL DEFAULT 'REAL',
  `cod_usuario` VARCHAR(20) NULL DEFAULT NULL,
  `id_aeropuerto` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UK_EVENTO_AEROPUERTO_CODIGO` (`codigo`),
  INDEX `IDX_EVENTO_AEROPUERTO_ESPACIO` (`espacio`, `tipo_escenario`, `estado`, `fh_inicio`),
  INDEX `IDX_EVENTO_AEROPUERTO_AEROPUERTO` (`id_aeropuerto`),
  CONSTRAINT `FK_EVENTO_AEROPUERTO_AEROPUERTO` FOREIGN KEY (`id_aeropuerto`) REFERENCES `AEROPUERTO` (`id`)
);

-- -----------------------------------------------------
-- RESUMEN_PLAN (una fila por replanificación de la operación: historial del Dashboard de Estado)
-- -----------------------------------------------------
CREATE TABLE `RESUMEN_PLAN` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `espacio` VARCHAR(20) NOT NULL DEFAULT 'REAL',
  `fh_planificacion` DATETIME NOT NULL,
  `utilizacion_temporal` DOUBLE NOT NULL,
  `desviacion_espacial` DOUBLE NOT NULL,
  `disposicion_operacional` DOUBLE NOT NULL,
  `pedidos_atendidos` INT NOT NULL,
  `pedidos_no_atendidos` INT NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `IDX_RESUMEN_PLAN_ESPACIO_FECHA` (`espacio`, `fh_planificacion`)
);

-- -----------------------------------------------------
-- PARAMETROS (fila única id = 1; valores default de la operación)
-- -----------------------------------------------------
CREATE TABLE `PARAMETROS` (
  `id` INT UNSIGNED NOT NULL DEFAULT 1,
  `max_dias_entrega_intracontinental` INT NOT NULL DEFAULT 2,
  `max_dias_entrega_intercontinental` INT NOT NULL DEFAULT 3,
  `max_horas_recojo` DOUBLE NOT NULL DEFAULT 2.0,
  `max_horas_estancia` DOUBLE NOT NULL DEFAULT 12.0,
  `min_horas_estancia` DOUBLE NOT NULL DEFAULT 1.0,
  `prob_replanificacion` DOUBLE NOT NULL DEFAULT 0.350,
  `d_min` DOUBLE NOT NULL DEFAULT 0.015,
  `i_max` INT NOT NULL DEFAULT 2,
  `ele_min` INT NOT NULL DEFAULT 1,
  `ele_max` INT NOT NULL DEFAULT 3,
  `k_min` INT NOT NULL DEFAULT 3,
  `k_max` INT NOT NULL DEFAULT 5,
  `n_max` INT NOT NULL DEFAULT 5,
  `t_max` INT NOT NULL DEFAULT 15,
  `f_ua` DOUBLE NOT NULL DEFAULT 1.015,
  `f_ut` DOUBLE NOT NULL DEFAULT 5000.0,
  `f_de` DOUBLE NOT NULL DEFAULT 2000.0,
  `f_do` DOUBLE NOT NULL DEFAULT 3000.0,
  `f_lj` DOUBLE NOT NULL DEFAULT 0.0085,
  -- Automatización y sistema
  --  replanificacion_automatica: interruptor general. Con "al registrar pedidos" y/o "al registrar eventos" la
  --  replanificación se programa para N minutos después del primer registro; con ambos apagados, cada N minutos.
  `replanificacion_automatica` BOOLEAN NOT NULL DEFAULT TRUE,
  `replanificar_al_registrar_pedido` BOOLEAN NOT NULL DEFAULT TRUE,
  `replanificar_al_registrar_evento` BOOLEAN NOT NULL DEFAULT TRUE,
  `minutos_espera_replanificacion` INT NOT NULL DEFAULT 10,
  `minutos_umbral_replanificacion` INT NOT NULL DEFAULT 5,
  `purga_automatica` BOOLEAN NOT NULL DEFAULT TRUE,
  `minutos_espera_purga` INT NOT NULL DEFAULT 60,
  `dias_conservacion` INT NOT NULL DEFAULT 7,
  -- Alertas de ocupación en %: hasta 'amarillo' es verde y desde 'rojo' es rojo
  `alerta_almacen_amarillo` INT NOT NULL DEFAULT 50,
  `alerta_almacen_rojo` INT NOT NULL DEFAULT 85,
  `alerta_vuelo_amarillo` INT NOT NULL DEFAULT 50,
  `alerta_vuelo_rojo` INT NOT NULL DEFAULT 85,
  `verificar_salud` BOOLEAN NOT NULL DEFAULT TRUE,
  `max_simulaciones_usuario` INT NOT NULL DEFAULT 3,
  `max_importaciones_usuario` INT NOT NULL DEFAULT 3,
  `max_exportaciones_usuario` INT NOT NULL DEFAULT 3,
  `max_fallos_sesion` INT NOT NULL DEFAULT 3,
  `minutos_bloqueo_sesion` INT NOT NULL DEFAULT 10,
  -- Demo (máximos de pedidos y eventos: solo los de simulación)
  `demo_activa` BOOLEAN NOT NULL DEFAULT TRUE,
  `max_demos` INT NOT NULL DEFAULT 3,
  `horas_borrar_demo` INT NOT NULL DEFAULT 24,
  `max_pedidos_demo` INT NOT NULL DEFAULT 1000,
  `max_eventos_demo` INT NOT NULL DEFAULT 200,
  -- Reglas del servicio
  `precio_producto` DECIMAL(10,2) NOT NULL DEFAULT 69.67,
  `max_pedidos_en_curso_cliente` INT NOT NULL DEFAULT 5,
  `max_productos_pedido` INT NOT NULL DEFAULT 999,
  `horas_limite_cancelacion` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  CONSTRAINT `CK_PARAMETROS_FILA_UNICA` CHECK (`id` = 1),
  CONSTRAINT `CK_PARAMETROS_ESPERA` CHECK (`minutos_espera_replanificacion` BETWEEN 5 AND 30),
  CONSTRAINT `CK_PARAMETROS_UMBRAL` CHECK (`minutos_umbral_replanificacion` BETWEEN 5 AND 10),
  CONSTRAINT `CK_PARAMETROS_PURGA` CHECK (`minutos_espera_purga` BETWEEN 60 AND 180),
  CONSTRAINT `CK_PARAMETROS_ESTANCIA` CHECK (`min_horas_estancia` < `max_horas_estancia`),
  CONSTRAINT `CK_PARAMETROS_ALERTAS` CHECK (`alerta_almacen_amarillo` + 10 <= `alerta_almacen_rojo` AND `alerta_vuelo_amarillo` + 10 <= `alerta_vuelo_rojo`)
);

SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;
