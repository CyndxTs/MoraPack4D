# 📦 MoraPack4D

**Planificador y visualizador logístico de tráfico aéreo.** ✈️

Sistema web que optimiza el traslado de productos a nivel global. Divide cada pedido en **lotes**, que pueden separarse o reagruparse en puntos intermedios, y los asigna a rutas de forma adaptativa según los plazos de entrega y las capacidades de vuelos y aeropuertos en cada momento.

**Versión actual: 3.0.0**

---

## ✨ Qué hace

- 🧭 **Planificación de rutas:** calcula con una metaheurística GVNS la ruta de cada pedido, desde una sede hasta su destino, respetando plazos de entrega, capacidades y horarios de los aeropuertos. Un pedido hacia una sede se atiende al instante, sin ruta.
- 🔁 **Replanificación automática o manual:** reorganiza los envíos afectados cuando un vuelo se cancela, se reprograma o cambia de capacidad. Automática: unos minutos después de registrar pedidos o eventos, o cada N minutos.
- 🗺️ **Trackeo en vivo 2D:** muestra vuelos, sedes y pedidos en un mapa que se actualiza en tiempo real.
- 🧪 **Simulación semanal:** planifica una semana completa con pedidos y eventos propios, sin tocar la operación.
- 🎬 **Simular entrega:** el cliente ve cómo viajarían sus pedidos activos, aunque todavía no tengan ruta. Todo se calcula en memoria.
- 🧳 **Cuentas demo aisladas:** cada navegador trabaja en su propio espacio, con sus propios pedidos y eventos.
- 🏢 **Eventos de aeropuerto:** cierre, reapertura, designación y retiro de sede. Se aplican cuando terminan los envíos ya aceptados.
- 📊 **Dashboard de Estado:** ocupación de rutas, plazo utilizado y desviación espacial, con su evolución entre planes.
- 📥 **Importación de datos:** carga aeropuertos, planes de vuelo, y pedidos y eventos de simulación desde archivos `.txt` (200 MB cada uno). Con **Omitir errores**, salta las líneas con error y guarda el resto.
- 🗃️ **Desactivar sin romper la operación:** países, aeropuertos, planes y cuentas dejan de aceptar lo nuevo al instante y se cierran cuando terminan lo pendiente.
- 📄 **Exportación de reportes:** genera reportes en PDF y TXT, y los puede enviar por correo.
- 🧾 **Panel de tareas:** importaciones, simulaciones, reportes y acciones en un panel global "Tareas en curso", con su avance.
- 🔐 **Autenticación:** sesión con **JWT**, registro por **correo** con código de verificación de 6 dígitos e inicio de sesión con **Google**.

---

## 🧪 Probar la aplicación

| 🔗 | Servicio | URL |
|---|---|---|
| 🖥️ | **Web** | https://cdx-morapack4d.onrender.com/ |
| ⚙️ | **API** | https://cdx-morapack4d-server.onrender.com/ |

El server usa un plan gratuito: si nadie lo ha usado en un rato, la primera carga puede tardar un par de minutos.

### Tipos de Cuenta

| Rol | Qué puede hacer | Correo DEMO | Permisos DEMO |
|---|---|---|---|
| 🛡️ Administrador | Gestiona usuarios, países, aeropuertos, sedes y sus eventos, y los parámetros del sistema y del algoritmo. | `administrador@morapack4d.com` | Solo consulta: ve todo eso, pero no modifica nada. |
| 🛠️ Trabajador | Opera la planificación: operación en vivo, simulación semanal, pedidos, planes de vuelo, eventos de vuelo y reportes. | `trabajador@morapack4d.com` | Lo mismo, dentro de su demo. Los planes de vuelo solo los consulta. |
| 🧳 Cliente | Registra y cancela pedidos, sigue sus envíos, simula su entrega y administra su cuenta. | `cliente@morapack4d.com` | Lo mismo, dentro de su demo. No puede cambiar los datos de la cuenta. |

Todas las cuentas demo usan la contraseña `12345678`.

**Cómo funciona la demo**

- Empieza **sin pedidos ni eventos**. Los aeropuertos, las sedes y los planes de vuelo ya están cargados.
- Las tres cuentas comparten la misma demo dentro de un navegador: lo que registra el cliente lo ve el trabajador. Otro navegador recibe otra demo.
- Cada demo guarda hasta **1000 pedidos de simulación** y **200 eventos de simulación**. Los de operación no cuentan para ese límite; el cliente puede tener hasta 5 pedidos en curso.
- Solo puede haber 3 demos abiertas a la vez.
- Sus datos se borran cuando queda sin uso o cuando el server se reinicia.

### Probar la simulación semanal

Los pedidos de simulación **no vienen cargados**: cada demo carga los suyos.

1. Descarga uno de estos archivos de `archive/pedidos/simulacion/`. Cada uno trae 1000 pedidos, justo el límite de una demo, así que solo cabe uno:
   - [`PedidosCandy_vSM-hard.txt`](./archive/pedidos/simulacion/PedidosCandy_vSM-hard.txt)
   - [`PedidosCandy_vSM-easy.txt`](./archive/pedidos/simulacion/PedidosCandy_vSM-easy.txt)
2. Inicia sesión como **trabajador**.
3. Entra a **Pedidos**, pulsa **Registrar pedidos**, elige **Simulación** y luego **Archivo**, e importa el archivo. Su avance se ve en "Tareas en curso".
4. Entra a **Simulación** y configúrala. Se recomienda:

| Campo | Valor |
|---|---|
| Fecha y hora de inicio | `02/12/2025` a las `08:00` |
| Multiplicador temporal | `180` |
| Resto de opciones | Las que vienen por defecto |

5. Pulsa **Planear** y mira cómo los vuelos se dibujan en el mapa. A ese ritmo, la semana simulada dura aproximadamente 1 hora.

### Probar la vista de cliente

1. Inicia sesión como **cliente** y registra un pedido en **Nuevo pedido**.
2. En **Mis envíos**, pulsa **Simular entrega** para ver su recorrido completo. La velocidad va de x600 a x4800.
3. Para darle una ruta en la operación, espera la replanificación automática o entra como **trabajador** y replanifica desde **Operación**.

---

## 🧰 Stack

| Capa | Tecnologías |
|---|---|
| ⚙️ **Back** | Java 21, Spring Boot 3.5, Spring Data JPA, Spring Security, JWT, WebSocket/STOMP, OpenPDF, Maven |
| 🎨 **Front** | React 18, Vite 7, React Router 7, Axios, Leaflet, three.js, Recharts, STOMP.js, SASS |
| 🗃️ **Base de datos** | MySQL · TiDB Cloud |
| ✉️ **Correo** | Brevo |
| ☁️ **Despliegue** | Render |

### 🏗️ Arquitectura

```mermaid
flowchart LR
    U(["🧑 Navegador"]):::user --> C["🖥️ Client React"]:::front
    C -->|"REST + JWT"| S["⚙️ Server Spring Boot"]:::back
    S -->|"WebSocket STOMP<br/>solución en vivo y avance de tareas"| C
    S -->|"tareas programadas<br/>replanificación, bajas, purga y demos"| S
    S -->|"JPA"| D[("🗃️ MySQL / TiDB")]:::db
    S -->|"valida token"| G["🔑 Google"]:::auth
    S -->|"códigos y reportes"| M["✉️ Brevo"]:::auth

    classDef user fill:#fef3c7,stroke:#d97706,color:#78350f,stroke-width:2px
    classDef front fill:#dbeafe,stroke:#2563eb,color:#1e3a8a,stroke-width:2px
    classDef back fill:#ede9fe,stroke:#7c3aed,color:#4c1d95,stroke-width:2px
    classDef db fill:#fee2e2,stroke:#dc2626,color:#7f1d1d,stroke-width:2px
    classDef auth fill:#dcfce7,stroke:#16a34a,color:#14532d,stroke-width:2px
```

### 🗄️ Modelo de datos

El DDL vigente es el que ejecuta el seed: [`server/src/main/resources/db/seed/01_ddl.sql`](./server/src/main/resources/db/seed/01_ddl.sql).

```mermaid
erDiagram
    CONTINENTE ||--o{ PAIS : tiene
    PAIS ||--o{ AEROPUERTO : ubica
    PAIS ||--o{ USUARIO : pertenece
    USUARIO ||--o{ SESION : abre

    USUARIO ||--o{ PEDIDO : registra
    AEROPUERTO ||--o{ PEDIDO : "destino de"
    PEDIDO ||--o{ SEGMENTACION : divide
    SEGMENTACION ||--o{ LOTE : genera
    RUTA ||--o{ LOTE : transporta
    LOTE ||--o{ REGISTRO : "pasa por"
    AEROPUERTO ||--o{ REGISTRO : almacena

    RUTA ||--o{ RUTA_POR_VUELO : "se compone de"
    VUELO ||--o{ RUTA_POR_VUELO : "forma parte"
    PLAN ||--o{ VUELO : "instancia diaria"
    PLAN ||--o{ EVENTO_VUELO : afecta
    AEROPUERTO ||--o{ EVENTO_AEROPUERTO : afecta
```

| Grupo | Tablas | Para qué sirven |
|---|---|---|
| 🌎 Ubicación | `continente`, `pais`, `aeropuerto` | El aeropuerto con `es_sede = 1` es un origen; los demás son destinos. |
| 👤 Accesos | `usuario`, `sesion`, `verificacion_correo` | Cuentas por rol, sesiones por dispositivo y códigos de 6 dígitos. |
| 🧳 Demo | `visita_demo` | Una fila por cada demo abierta. Su código es el `espacio` de sus datos. |
| 📦 Pedidos | `pedido`, `segmentacion`, `lote` | Un pedido se divide en lotes y cada lote viaja por una ruta. |
| ✈️ Vuelos | `plan`, `vuelo`, `ruta`, `ruta_por_vuelo` | El plan es la plantilla diaria, el vuelo su instancia y la ruta es la secuencia de vuelos. |
| 🏬 Almacenes | `registro` | Ingreso y egreso de lotes en cada aeropuerto. |
| ⚠️ Cambios | `evento_vuelo`, `evento_aeropuerto` | De vuelo: cancelación, reprogramación o reajuste de capacidad. De aeropuerto: cierre, reapertura, designación o retiro de sede. |
| 📊 Historial | `resumen_plan` | Una fila por replanificación, para el Dashboard de Estado. |
| 🎛️ Configuración | `parametros` | Fila única: sistema y demo, automatización, entregas y pedidos, y el algoritmo. |

Los pedidos, los eventos y las sesiones llevan una columna `espacio`: `REAL` para la operación o el código de una demo. Así ninguna demo ve ni modifica los datos reales.

---

## 📁 Estructura del repositorio

```
MoraPack4D/
├── client/                      Web en React + Vite
│   ├── public/                  Estáticos (íconos, mapas base)
│   └── src/
│       ├── api/                 Llamadas REST al server
│       ├── auth/                Sesión, login, registro, demo y guardas por rol
│       ├── components/          Piezas comunes: tablas, modales, globo, tarjetas
│       ├── layouts/             Barra y estructura de cada rol
│       ├── pages/               Pantallas de cliente, trabajador, administrador y la landing
│       ├── paginacion/          Tablas paginadas desde el server con búsqueda en BD
│       ├── parametros/          Nombre, rango y control de cada parámetro
│       ├── realtime/            Cliente STOMP y seguimiento de importaciones y exportaciones
│       ├── scenario/            Mapa, barra de herramientas y lógica de operación y simulación
│       └── tareas/              Panel global "Tareas en curso"
├── server/                      API en Spring Boot
│   └── src/
│       ├── main/java/.../morapack/   Controladores, servicios, entidades, repositorios y el GVNS
│       ├── main/resources/db/seed/   DDL y datos iniciales del seed
│       └── test/                     Pruebas unitarias
└── archive/                     Archivos de prueba para importar
    ├── aeropuertos/
    ├── pedidos/
    └── planes/
```

---

## 🔐 Variables de entorno

### ⚙️ Server (`server/.env`, a partir de `server/.env.example`)

| Variable | Descripción |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `dev` = MySQL local, `tidb` = TiDB Cloud. |
| `SERVER_PORT` | Puerto del back (8080 por defecto). |
| `SHOW_SQL` | `true` para ver las consultas SQL en consola. |
| `CORS_ORIGINS` | Dominios del front permitidos, separados por coma. |
| `LOCAL_DB_HOST`, `LOCAL_DB_PORT`, `LOCAL_DB_NAME`, `LOCAL_DB_USER`, `LOCAL_DB_PASSWORD` | Conexión a MySQL local. |
| `TIDB_DB_HOST`, `TIDB_DB_PORT`, `TIDB_DB_NAME`, `TIDB_DB_USER`, `TIDB_DB_PASSWORD` | Conexión a TiDB Cloud. |
| `BREVO_API_KEY`, `MAIL_REMITENTE`, `MAIL_REMITENTE_NOMBRE` | Envío de correos. Sin la key, el código se imprime en consola. |
| `GOOGLE_CLIENT_ID` | El mismo Client ID que usa el front. |
| `JWT_SECRET` | Clave para firmar los tokens. |

Opcionales, para ajustar las tareas en segundo plano:

| Variable | Por defecto | Descripción |
|---|---|---|
| `HILOS_IMPORTACION` | 36 | Importaciones a la vez en todo el server. |
| `HILOS_SIMULACION` | 18 | Simulaciones semanales a la vez. |
| `HILOS_EXPORTACION` | 18 | Reportes a la vez. |
| `HILOS_SIMULACION_CLIENTE` | 5 | Simulaciones de entrega a la vez. |
| `HILOS_OPERACION` | 4 | Replanificaciones a la vez: la real y las demos. |
| `DB_POOL_SIZE` | Se calcula | Conexiones a la BD. Son 22 con los valores de arriba. |
| `MEMORIA_BASE_MB` | 192 | RAM que se aparta para el server. |
| `MEMORIA_SIMULACION_MB` | 48 | RAM que reserva cada simulación. Si no cabe otra, espera en cola. |

### 🖥️ Client (`client/.env.local`, a partir de `client/.env.example`)

| Variable | Descripción |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Client ID de Google. |
| `VITE_API_URL` | Vacía en desarrollo (Vite redirige `/api` y `/ws` a `localhost:8080`). Para otro server, su dominio. |

---

## 📜 Scripts

| Comando | Dónde | Qué hace |
|---|---|---|
| `./mvnw clean compile` o `.\mvnw.cmd clean compile` | `server/` | Compila el server desde cero. |
| `./seed.sh` o `.\seed.ps1` | `server/` | Borra las tablas, las recrea y carga continentes, países, usuarios iniciales y parámetros. |
| `./mvnw spring-boot:run` o `.\mvnw.cmd spring-boot:run` | `server/` | Levanta la API en `localhost:8080`. |
| `npm install` | `client/` | Instala las dependencias del front. |
| `npm run dev` | `client/` | Servidor de desarrollo de Vite en `localhost:5173`. |
| `npm run build` | `client/` | Genera el build de producción. |
| `npm run preview` | `client/` | Sirve el build en local. |

### 🌱 Después de correr el seed

El seed deja el sistema sin aeropuertos, planes ni sedes. Para que se pueda planificar, con una cuenta que no sea demo:

1. **Administrador → Aeropuertos:** importa el archivo de `archive/aeropuertos/`.
2. **Trabajador → Planes:** importa el archivo de `archive/planes/`.
3. **Administrador → Aeropuertos:** designa al menos una sede. Sin sedes no se planifica ningún pedido.

También puedes designar las sedes desde el archivo de aeropuertos, escribiendo `SEDE` al final de su línea.
