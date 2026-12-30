# 📦 MoraPack4D

**Planificador y visualizador logístico de tráfico aéreo.** ✈️

Sistema web que optimiza el traslado de productos a nivel global. Divide cada pedido en **lotes**, que pueden separarse o reagruparse en puntos intermedios, y los asigna a rutas de forma adaptativa según los plazos de entrega y las capacidades de vuelos y aeropuertos en cada momento.

---

## ✨ Qué hace

- 🧭 **Planificación de rutas:** calcula la ruta de cada pedido con una metaheurística GVNS, según plazos, capacidades y horarios.
- 🔁 **Replanificación:** reorganiza los envíos cuando cambian los pedidos o los vuelos, de forma automática o manual.
- 🗺️ **Trackeo en vivo 2D:** muestra vuelos, sedes y pedidos en un mapa en tiempo real.
- 🧪 **Simulación semanal:** planifica una semana completa sin tocar la operación.
- 🎬 **Simular envíos:** el cliente ve en el mapa el recorrido de los pedidos que elija.
- 🧳 **Cuentas demo:** cada navegador trabaja en su propio espacio aislado.
- 🏢 **Eventos de aeropuerto:** cierre, reapertura, designación y retiro de sede.
- 📊 **Dashboard de Estado:** ocupación de rutas, plazo utilizado y desviación espacial.
- 📥 **Importación de datos:** carga aeropuertos, planes, pedidos y eventos desde archivos `.txt`.
- 🗃️ **Desactivación segura:** países, aeropuertos, planes y cuentas se cierran al terminar lo pendiente.
- 📄 **Reportes:** en PDF y TXT, para descargar o enviar por correo.
- 🧾 **Panel de actividades:** avance de importaciones, simulaciones y reportes en un solo lugar.
- 🔐 **Autenticación:** registro por correo con código de verificación o inicio de sesión con Google.

---

## 👥 Tipos de Cuenta

| Rol | Qué puede hacer | Permiso de DEMO |
|---|---|---|
| 🛡️ Administrador | Gestiona usuarios, países, aeropuertos, sedes y sus eventos, y los parámetros del sistema y del algoritmo. | Solo consulta: ve todo eso, pero no modifica nada. |
| 🛠️ Trabajador | Opera la planificación: operación en vivo, simulación semanal, pedidos, planes de vuelo, eventos de vuelo y reportes. | Lo mismo, dentro de su demo. Los planes de vuelo solo los consulta. |
| 🧳 Cliente | Registra y cancela pedidos, sigue sus envíos, simula su entrega y administra su cuenta. | Lo mismo, dentro de su demo. No puede cambiar los datos de la cuenta. |

**Cómo funciona la demo**

- Empieza **sin pedidos ni eventos**. Los aeropuertos, las sedes y los planes de vuelo ya están cargados.
- Las tres cuentas comparten la misma demo dentro de un navegador: lo que registra el cliente lo ve el trabajador. Otro navegador recibe otra demo.
- Cada demo guarda hasta **1000 pedidos de simulación** y **200 eventos de simulación**. Los de operación no cuentan para ese límite; el cliente puede tener hasta 5 pedidos en curso.
- Solo puede haber 3 demos abiertas a la vez.
- Sus datos se borran cuando queda sin uso o cuando el server se reinicia.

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
    S -->|"WebSocket STOMP<br/>planes en vivo y avance de actividades"| C
    S -->|"tareas programadas<br/>replanificación, bajas, purga y demos"| S
    S -->|"JPA"| D[("🗃️ MySQL / TiDB")]:::db
    S -->|"valida token"| G["🔑 Google"]:::auth
    S -->|"códigos y reportes"| M["✉️ Brevo"]:::auth
    A["⏰ GitHub Actions<br/>+ cron-job.org"]:::cron -->|"ping a /api/health"| S

    classDef user fill:#fef3c7,stroke:#d97706,color:#78350f,stroke-width:2px
    classDef front fill:#dbeafe,stroke:#2563eb,color:#1e3a8a,stroke-width:2px
    classDef back fill:#ede9fe,stroke:#7c3aed,color:#4c1d95,stroke-width:2px
    classDef db fill:#fee2e2,stroke:#dc2626,color:#7f1d1d,stroke-width:2px
    classDef auth fill:#dcfce7,stroke:#16a34a,color:#14532d,stroke-width:2px
    classDef cron fill:#e5e7eb,stroke:#4b5563,color:#1f2937,stroke-width:2px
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
    PEDIDO ||--o{ PEDIDO_TRAMO : "guarda su recorrido"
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
| 🌎 Ubicación | `continente`, `pais`, `aeropuerto` | Ubican los aeropuertos del mundo y distinguen las sedes, desde donde salen los envíos, de los destinos. |
| 👤 Accesos | `usuario`, `sesion`, `verificacion_correo` | Guardan las cuentas de cada rol, los dispositivos conectados y los códigos de verificación. |
| 🧳 Demo | `visita_demo` | Identifica cada demo para mantener sus datos separados de los reales. |
| 📦 Pedidos | `pedido`, `segmentacion`, `lote`, `pedido_tramo` | Dividen cada pedido en lotes que pueden viajar por rutas distintas y conservan el recorrido de los ya entregados. |
| ✈️ Vuelos | `plan`, `vuelo`, `ruta`, `ruta_por_vuelo` | Definen los vuelos que se repiten a diario, los que salen cada día y las rutas que se arman al combinarlos. |
| 🏬 Almacenes | `registro` | Anota cuándo entra y sale cada lote de un aeropuerto. |
| ⚠️ Cambios | `evento_vuelo`, `evento_aeropuerto` | Registran los imprevistos que alteran los vuelos y los cambios en el funcionamiento de los aeropuertos. |
| 📊 Historial | `resumen_plan` | Resume cada replanificación para mostrar su evolución en el Dashboard. |
| 🎛️ Configuración | `parametros` | Reúne los ajustes del sistema, la operación, las entregas y el algoritmo. |

---

## 📁 Estructura del repositorio

```
MoraPack4D/
├── .github/workflows/           Tarea diaria que despierta el server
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
│       └── tareas/              Panel global "Actividades en curso"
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

### 🖥️ Client (`client/.env.local`, a partir de `client/.env.example`)

| Variable | Descripción |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Client ID de Google. |
| `VITE_API_URL` | Vacía en desarrollo (Vite redirige `/api` y `/ws` a `localhost:8080`). Para otro server, su dominio. |

---

## 📜 Scripts

| Comando | Dónde | Qué hace |
|---|---|---|
| `./seed.sh` o `.\seed.ps1` | `server/` | Borra las tablas, las recrea y carga continentes, países, usuarios iniciales y parámetros. |
| `./mvnw clean compile` o `.\mvnw.cmd clean compile` | `server/` | Compila el server desde cero. |
| `./mvnw spring-boot:run` o `.\mvnw.cmd spring-boot:run` | `server/` | Levanta la API en `localhost:8080`. |
| `npm install` | `client/` | Instala las dependencias del front. |
| `npm run dev` | `client/` | Servidor de desarrollo de Vite en `localhost:5173`. |
