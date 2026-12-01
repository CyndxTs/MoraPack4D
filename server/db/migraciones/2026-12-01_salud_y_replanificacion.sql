-- =====================================================================================
--  MoraPack4D - Migración 2026-12-01
--  Para una BD que ya tiene datos (TiDB en producción) y NO se quiere reiniciar con el seed.
--  El seed (db/seed/*.sql) ya incluye estos cambios: si corres ./seed.sh no hace falta esto.
--
--  1. Nueva columna `verificar_salud`: muestra a todos el chequeo de salud del server/BD al entrar.
--  2. La replanificación automática y la de eventos quedan desactivadas (solo con el botón).
-- =====================================================================================

ALTER TABLE `PARAMETROS` ADD COLUMN `verificar_salud` BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE `PARAMETROS` ALTER COLUMN `replanificacion_automatica` SET DEFAULT FALSE;
ALTER TABLE `PARAMETROS` ALTER COLUMN `replanificar_al_registrar_evento` SET DEFAULT FALSE;

UPDATE `PARAMETROS`
SET `replanificacion_automatica` = FALSE,
    `replanificar_al_registrar_evento` = FALSE
WHERE `id` = 1;
