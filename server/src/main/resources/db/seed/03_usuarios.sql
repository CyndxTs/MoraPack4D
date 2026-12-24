-- =====================================================================================
--  MoraPack4D - DML: cuentas iniciales (la contraseña se guarda solo como hash BCrypt)
--  - @morapack4d.com: cuentas DEMO (es_demo = 1). Cada navegador que entra trabaja en su propio espacio, solo puede
--    guardar sus pedidos y eventos, y sus datos se borran solos (ver VISITA_DEMO y PARAMETROS).
--  - @cdx.com: cuentas reales del equipo.
--  - Todo usuario necesita un país: se usa 'Perú' (creado en 02_paises.sql).
--  - Códigos por rol: CLIENTE '0000001', TRABAJADOR 'TRA0001', ADMINISTRADOR 'ADM0001'.
--    Los siguientes usuarios de cada rol continúan desde el máximo de su rol + 1.
-- =====================================================================================

INSERT INTO `USUARIO` (`codigo`, `rol`, `nombres`, `apellidos`, `correo`, `contrasenia`, `estado`, `id_pais`, `es_demo`)
SELECT 'ADM0001', 'ADMINISTRADOR', 'Administrador', 'Demo', 'administrador@morapack4d.com', '$2a$10$VaieX.Ypss96B9W9kYndFu/ZW6f4EGApGFqgJKsBDdCEcu9.dQ2Qq', 'OFFLINE', p.`id`, 1
FROM `PAIS` p WHERE p.`nombre` = 'Perú';

INSERT INTO `USUARIO` (`codigo`, `rol`, `nombres`, `apellidos`, `correo`, `contrasenia`, `estado`, `id_pais`, `es_demo`)
SELECT 'TRA0001', 'TRABAJADOR', 'Trabajador', 'Demo', 'trabajador@morapack4d.com', '$2a$10$VaieX.Ypss96B9W9kYndFu/ZW6f4EGApGFqgJKsBDdCEcu9.dQ2Qq', 'OFFLINE', p.`id`, 1
FROM `PAIS` p WHERE p.`nombre` = 'Perú';

INSERT INTO `USUARIO` (`codigo`, `rol`, `nombres`, `apellidos`, `correo`, `contrasenia`, `estado`, `id_pais`, `es_demo`)
SELECT '0000001', 'CLIENTE', 'Cliente', 'Demo', 'cliente@morapack4d.com', '$2a$10$VaieX.Ypss96B9W9kYndFu/ZW6f4EGApGFqgJKsBDdCEcu9.dQ2Qq', 'OFFLINE', p.`id`, 1
FROM `PAIS` p WHERE p.`nombre` = 'Perú';

INSERT INTO `USUARIO` (`codigo`, `rol`, `nombres`, `apellidos`, `correo`, `contrasenia`, `estado`, `id_pais`, `es_demo`)
SELECT 'ADM0002', 'ADMINISTRADOR', 'Administrador', 'CDX', 'administrador@cdx.com', '$2a$10$VaieX.Ypss96B9W9kYndFu/ZW6f4EGApGFqgJKsBDdCEcu9.dQ2Qq', 'OFFLINE', p.`id`, 0
FROM `PAIS` p WHERE p.`nombre` = 'Perú';

INSERT INTO `USUARIO` (`codigo`, `rol`, `nombres`, `apellidos`, `correo`, `contrasenia`, `estado`, `id_pais`, `es_demo`)
SELECT 'TRA0002', 'TRABAJADOR', 'Trabajador', 'CDX', 'trabajador@cdx.com', '$2a$10$VaieX.Ypss96B9W9kYndFu/ZW6f4EGApGFqgJKsBDdCEcu9.dQ2Qq', 'OFFLINE', p.`id`, 0
FROM `PAIS` p WHERE p.`nombre` = 'Perú';

INSERT INTO `USUARIO` (`codigo`, `rol`, `nombres`, `apellidos`, `correo`, `contrasenia`, `estado`, `id_pais`, `es_demo`)
SELECT '0000002', 'CLIENTE', 'Cliente', 'CDX', 'cliente@cdx.com', '$2a$10$VaieX.Ypss96B9W9kYndFu/ZW6f4EGApGFqgJKsBDdCEcu9.dQ2Qq', 'OFFLINE', p.`id`, 0
FROM `PAIS` p WHERE p.`nombre` = 'Perú';
